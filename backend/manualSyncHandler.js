const express = require('express');
const router = express.Router();
const sql = require('mssql');
const axios = require('axios');
const logger = require('./utils/logger');
const { getTableName, tableExists, getPool } = require('./modal/db');

// Helper to push transformed payload to Darwinbox API
const pushToAPI = async (payload) => {
  if (!payload) {
    return { success: true, successCount: 0, failedCount: 0, failed: [] };
  }

  const apiUrl = process.env.EXTERNAL_API_URL || "API URL NOT LOADED ...CHECK ENV";
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 2000;

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const isInternalServerError = (error) => {
    const httpStatus = error.response?.status;
    const body = error.response?.data || {};
    const bodyMessage = (body.message || '').toLowerCase();
    const bodyStatusCode = String(body.statusCode || '');
    const bodyStatus = (body.status || '').toLowerCase();
    const errorMessage = (error.message || '').toLowerCase();

    if (httpStatus && httpStatus >= 500) return true;
    if (bodyStatusCode === '500') return true;
    if (bodyStatus === 'failed' && bodyMessage.includes('internal server error')) return true;
    if (errorMessage.includes('internal server error')) return true;

    return false;
  };

  let totalRecords = 0;
  if (payload.attendance) {
    for (const empId in payload.attendance) {
      totalRecords += payload.attendance[empId].length;
    }
  }

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(apiUrl, payload, {
        auth: {
          username: process.env.API_USERNAME,
          password: process.env.PASSWORD
        },
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      const apiResponseData = response.data || {};

      console.log("response from darwinbox", apiResponseData);
      return {
        success: true,
        successCount: totalRecords,
        failedCount: 0,
        failed: [],
        apiResponse: apiResponseData
      };
    } catch (error) {
      const lastError = error.response?.data?.message || error.message || 'Unknown Error';
      const status = error.response?.status || 'Unknown Status';

      if (!isInternalServerError(error) || attempt === MAX_RETRIES) {
        logger.error(`[API-ERROR] Status: ${status} | Message: ${lastError}`);
        return {
          success: false,
          successCount: 0,
          failedCount: totalRecords,
          failed: [{ record: payload, error: lastError }],
          apiResponse: error.response?.data || {}
        };
      }

      logger.warning(`[API-RETRY] Attempt ${attempt}/${MAX_RETRIES} | Status: ${status} | Message: ${lastError}, retrying in ${RETRY_DELAY_MS}ms...`);
      await delay(RETRY_DELAY_MS);
    }
  }
};

// Formatter for formattedDateTime
const formatDateTime = (timestamp) => {
  const date = new Date(timestamp * 1000);
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0') + ' ' +
    String(date.getHours()).padStart(2, '0') + ':' +
    String(date.getMinutes()).padStart(2, '0') + ':' +
    String(date.getSeconds()).padStart(2, '0');
};

// Helper to stream JSON chunks to client
const sendChunk = (res, type, message, data = null) => {
  res.write(JSON.stringify({ type, message, data, timestamp: new Date().toLocaleTimeString() }) + '\n');
};

// Helper: dump full raw API response + per-employee breakdown with counts
const sendAPIResponseBreakdown = (res, pushResult) => {
  const rawResponse = pushResult.apiResponse || {};

  // 1. Full raw JSON response
  sendChunk(res, 'info', '--- Full Darwinbox API Response ---', rawResponse);

  // 2. Per-employee breakdown
  const attendanceStatus = rawResponse.attendance_status || {};
  const empIds = Object.keys(attendanceStatus);
  const successList = empIds.filter(id => attendanceStatus[id].status === 1);
  const failedList = empIds.filter(id => attendanceStatus[id].status !== 1);

  if (empIds.length > 0) {
    sendChunk(res, 'info',
      `=== Darwinbox Response | Total: ${empIds.length} | Success: ${successList.length} | Failed: ${failedList.length} ===`);
    empIds.forEach(empId => {
      const empResult = attendanceStatus[empId];
      const empStatus = empResult.status === 1 ? 'SUCCESS' : 'FAILED';
      const refPart = empResult.ref_id ? ` | ref_id: ${empResult.ref_id}` : '';
      const line = `Employee [${empId}]: [${empStatus}] ${empResult.message || '(no message)'}${refPart}`;
      sendChunk(res, empStatus === 'SUCCESS' ? 'success' : 'error', line);
    });
    sendChunk(res, 'info', '=== End of Employee Response ===');
  } else {
    sendChunk(res, 'info', 'No attendance_status entries returned in API response.');
  }
};

// 1. Bulk Date Range Sync
router.post('/api/sync/range', async (req, res) => {
  try {
    const { startDate, endDate } = req.body;
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Start Date and End Date are required.' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    // Same month validation
    if (start.getFullYear() !== end.getFullYear() || start.getMonth() !== end.getMonth()) {
      return res.status(400).json({ error: 'Selected date range must be within the same calendar month.' });
    }

    // Check future date
    const today = new Date();
    if (end > today) {
      return res.status(400).json({ error: 'Cannot sync future data.' });
    }

    const year = start.getFullYear();
    const month = start.getMonth() + 1;
    const tableName = getTableName(year, month);

    const exists = await tableExists(tableName);
    if (!exists) {
      return res.status(404).json({ error: `Table ${tableName} not found in database.` });
    }

    // Set headers for Chunked streaming
    res.setHeader('Content-Type', 'application/json-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.status(200);

    sendChunk(res, 'info', `Establishing connection to MS SQL database...`);

    const dateStart = new Date(year, start.getMonth(), start.getDate());
    const dateEnd = new Date(year, end.getMonth(), end.getDate() + 1);
    const unixStart = Math.floor(dateStart.getTime() / 1000);
    const unixEnd = Math.floor(dateEnd.getTime() / 1000);

    const request = (await getPool()).request();
    const eventTypeInStr = process.env.EVENT_TYPE_IN || '4865,4867';
    const cleanedStr = eventTypeInStr.replace(/[\[\]]/g, '');
    const eventTypes = cleanedStr.split(',').map(e => parseInt(e.trim())).filter(e => !isNaN(e));

    const query = `
      SELECT 
        EVTLGUID as UniqueID,
        SRVDT as server_time,
        DEVDT as device_time, 
        USRID as user_id,
        EVT as event_type,
        DEVUID as device_id
      FROM [${tableName}]
      WHERE USRID IS NOT NULL
        AND EVT IN (${eventTypes.join(',')})
        AND DEVDT >= @dateStart
        AND DEVDT < @dateEnd
      ORDER BY DEVDT ASC
    `;

    request.input('dateStart', sql.BigInt, unixStart);
    request.input('dateEnd', sql.BigInt, unixEnd);

    logger.checkpoint(`[MANUAL-RANGE-SYNC] Executing range sync for ${startDate} to ${endDate}...`);
    sendChunk(res, 'info', `Database connected. Querying table for range: ${startDate} to ${endDate}`);

    const result = await request.query(query);
    const records = result.recordset;

    logger.success(`[MANUAL-RANGE-SYNC] Found ${records.length} records in range.`);
    sendChunk(res, 'info', `Successfully retrieved ${records.length} raw punch records.`);

    if (records.length === 0) {
      sendChunk(res, 'success', `No records found between ${startDate} and ${endDate}.`, {
        success: true,
        successCount: 0,
        failedCount: 0
      });
      return res.end();
    }

    sendChunk(res, 'info', `Transforming records to Darwinbox payload structure...`);
    const apiToken = process.env.EXTERNAL_API_TOKEN || "NOT LOADED TOKEN ...";
    const transformedData = {
      api_key: apiToken,
      attendance: records.reduce((acc, record) => {
        const empid = String(record.user_id);
        if (!acc[empid]) {
          acc[empid] = [];
        }
        acc[empid].push({
          id: String(parseInt(tableName.replace('T_LG', '') + String(record.UniqueID))),
          timestamp: formatDateTime(record.device_time),
          machineid: String(record.device_id),
          status: 1
        });
        return acc;
      }, {})
    };

    sendChunk(res, 'request', `Pushing ${records.length} records to external attendance endpoint...`);
    const pushResult = await pushToAPI(transformedData);

    if (pushResult.success) {
      sendChunk(res, 'success', `Sync complete. Status: 200 OK.`, pushResult);
      sendChunk(res, 'success', `Successfully pushed ${pushResult.successCount} records to Darwinbox API.`, pushResult);
    } else {
      sendChunk(res, 'error', `Sync complete with failures.`, pushResult);
      sendChunk(res, 'error', `Failed to push ${pushResult.failedCount} records.`, pushResult);
    }

    sendAPIResponseBreakdown(res, pushResult);
    res.end();
  } catch (error) {
    logger.error('[MANUAL-RANGE-SYNC-ERROR] ' + error.message);
    if (res.headersSent) {
      sendChunk(res, 'error', 'Error: ' + error.message);
      res.end();
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

// 2. Specific Employee Sync
router.post('/api/sync/employee', async (req, res) => {
  try {
    const { empid, startDate, endDate } = req.body;
    if (!empid || !startDate || !endDate) {
      return res.status(400).json({ error: 'Employee ID, Start Date, and End Date are required.' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    // Same month validation
    if (start.getFullYear() !== end.getFullYear() || start.getMonth() !== end.getMonth()) {
      return res.status(400).json({ error: 'Selected date range must be within the same calendar month.' });
    }

    // Check future date
    const today = new Date();
    if (end > today) {
      return res.status(400).json({ error: 'Cannot sync future data.' });
    }

    const year = start.getFullYear();
    const month = start.getMonth() + 1;
    const tableName = getTableName(year, month);

    const exists = await tableExists(tableName);
    if (!exists) {
      return res.status(404).json({ error: `Table ${tableName} not found in database.` });
    }

    // Set headers for Chunked streaming
    res.setHeader('Content-Type', 'application/json-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.status(200);

    sendChunk(res, 'info', `Establishing connection to MS SQL database...`);

    const dateStart = new Date(year, start.getMonth(), start.getDate());
    const dateEnd = new Date(year, end.getMonth(), end.getDate() + 1);
    const unixStart = Math.floor(dateStart.getTime() / 1000);
    const unixEnd = Math.floor(dateEnd.getTime() / 1000);

    const request = (await getPool()).request();
    const eventTypeInStr = process.env.EVENT_TYPE_IN || '4865,4867';
    const cleanedStr = eventTypeInStr.replace(/[\[\]]/g, '');
    const eventTypes = cleanedStr.split(',').map(e => parseInt(e.trim())).filter(e => !isNaN(e));

    const query = `
      SELECT 
        EVTLGUID as UniqueID,
        SRVDT as server_time,
        DEVDT as device_time, 
        USRID as user_id,
        EVT as event_type,
        DEVUID as device_id
      FROM [${tableName}]
      WHERE USRID = @empid
        AND EVT IN (${eventTypes.join(',')})
        AND DEVDT >= @dateStart
        AND DEVDT < @dateEnd
      ORDER BY DEVDT ASC
    `;

    request.input('empid', sql.VarChar, empid.trim());
    request.input('dateStart', sql.BigInt, unixStart);
    request.input('dateEnd', sql.BigInt, unixEnd);

    logger.checkpoint(`[MANUAL-EMPLOYEE-SYNC] Executing employee sync for ID ${empid} between ${startDate} and ${endDate}...`);
    sendChunk(res, 'info', `Database connected. Querying table for range: ${startDate} to ${endDate}`);
    sendChunk(res, 'info', `Filtering by User ID / Employee ID: "${empid}"`);

    const result = await request.query(query);
    const records = result.recordset;

    logger.success(`[MANUAL-EMPLOYEE-SYNC] Found ${records.length} records for employee ${empid}.`);
    sendChunk(res, 'info', `Successfully retrieved ${records.length} raw punch records.`);

    if (records.length === 0) {
      sendChunk(res, 'success', `No records found for employee ${empid} between ${startDate} and ${endDate}.`, {
        success: true,
        successCount: 0,
        failedCount: 0
      });
      return res.end();
    }

    sendChunk(res, 'info', `Transforming records to Darwinbox payload structure...`);
    const apiToken = process.env.EXTERNAL_API_TOKEN || "NOT LOADED TOKEN ...";
    const transformedData = {
      api_key: apiToken,
      attendance: {
        [empid.trim()]: records.map(record => ({
          id: String(parseInt(tableName.replace('T_LG', '') + String(record.UniqueID))),
          timestamp: formatDateTime(record.device_time),
          machineid: String(record.device_id),
          status: 1
        }))
      }
    };

    sendChunk(res, 'request', `Pushing ${records.length} records to external attendance endpoint...`);
    const pushResult = await pushToAPI(transformedData);

    if (pushResult.success) {
      sendChunk(res, 'success', `Sync complete. Status: 200 OK.`, pushResult);
      sendChunk(res, 'success', `Successfully pushed ${pushResult.successCount} records to Darwinbox API.`, pushResult);
    } else {
      sendChunk(res, 'error', `Sync complete with failures.`, pushResult);
      sendChunk(res, 'error', `Failed to push ${pushResult.failedCount} records.`, pushResult);
    }

    sendAPIResponseBreakdown(res, pushResult);
    res.end();
  } catch (error) {
    logger.error('[MANUAL-EMPLOYEE-SYNC-ERROR] ' + error.message);
    if (res.headersSent) {
      sendChunk(res, 'error', 'Error: ' + error.message);
      res.end();
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

module.exports = router;
