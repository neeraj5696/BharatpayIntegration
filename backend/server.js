// Polyfill diagnostics_channel.tracingChannel for older Node versions inside pkg
try {
  const dc = require('diagnostics_channel');
  if (typeof dc.tracingChannel !== 'function') {
    dc.tracingChannel = function (name) {
      return {
        name,
        subscribe() { },
        unsubscribe() { },
        traceSync(fn, context, thisArg, ...args) {
          return fn.apply(thisArg, args);
        },
        tracePromise(fn, context, thisArg, ...args) {
          return fn.apply(thisArg, args);
        },
        traceCallback(fn, position, context, thisArg, ...args) {
          return fn;
        },
        get hasSubscribers() {
          return false;
        }
      };
    };
  }
} catch (e) {
  // Ignore
}

// Polyfill AbortSignal.any for older Node versions inside pkg
if (typeof AbortSignal.any !== 'function') {
  AbortSignal.any = function (signals) {
    const controller = new AbortController();
    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort(signal.reason);
        return controller.signal;
      }
      signal.addEventListener('abort', () => {
        controller.abort(signal.reason);
      }, { once: true });
    }
    return controller.signal;
  };
}

const express = require('express');
const axios = require('axios');
const fs = require('fs');
const env = require('dotenv');
const cron = require('node-cron')
const path = require('path')
const sql = require('mssql');
const logger = require('./utils/logger.js');
const { getTableName, tableExists, getPool, connectDB } = require('./modal/db')
const { isLicenseValid, getLicenseStatus } = require('./license')

env.config()


const app = express();
const PORT = process.env.PORT;
const isPackaged = process.pkg !== undefined;
const basePath = isPackaged ? path.dirname(process.execPath) : __dirname;

const apiUrl = process.env.EXTERNAL_API_URL || "API URL NOT LOADED ...CHECK ENV"
const apiToken = process.env.EXTERNAL_API_TOKEN || "NOT LOADED TOKEN ...";

//middleware

app.use(express.json());
app.use(express.urlencoded({ extended: true }))

const manualSyncRouter = require('./manualSyncHandler');
const { CLIENT_RENEG_LIMIT } = require('tls');
app.use(manualSyncRouter);


let isSyncing = false

//first load the sync_state.json
const stateFile = path.join(basePath, './sync_state.json');

//load the sync state
const loadAllSyncState = () => {
  try {
    //if file exit then parsing the data
    if (fs.existsSync(stateFile)) {
      const data = JSON.parse(fs.readFileSync(stateFile, 'utf-8'))
      return data

    }
    else {
      logger.error('Sync State not exit in method loadAllsyncState')
      return { table: {} }
    }
  }
  catch (error) {
    logger.error('Syntax Error in loadAllSyncState : Catch Block')
    return { table: {} }

  }


}

//now loading the specific month state 
const loadSyncState = (tableName) => {
  try {
    if (fs.existsSync(stateFile)) {
      const data = JSON.parse(fs.readFileSync(stateFile, 'utf-8'))
      const tableData = data.tables?.[tableName]
      if (tableData) {
        return tableData.lastId || ""
      } else { return "" }
    }
    else {
      logger.info('No State file found in Method loadSyncState : Else Block ln: 78')
      return "";
    }
  } catch (error) {
    console.error('Syntax Error While Parsing and  loading Sync file : loadSyncState ln:82', error.message);
    return "";
  }
}

// now Saving the Sync_state file
const saveSyncState = (tableName, id) => {
  try {
    let stateData = { tables: {} }
    if (fs.existsSync(stateFile)) {
      stateData = JSON.parse(fs.readFileSync(stateFile, 'utf-8'))
    }
    if (!stateData.tables) {
      stateData.tables = {};
    }
    stateData.tables[tableName] = {
      lastId: id,
      lastSync: new Date().toISOString()
    };
    fs.writeFileSync(stateFile, JSON.stringify(stateData, null, 2));
  } catch (error) {
    console.warn('Syntax Error Saving Sync State :saveSyncState: ln:104', error.message);
  }
}


const fetchValidPunches = async (tableName, lastSyncId) => {
  try {
    const request = (await getPool()).request();
    const batchSize = process.env.BATCH_SIZE || 70;
    const eventTypeInStr = process.env.EVENT_TYPE_IN || '4865,4867';
    const cleanedStr = eventTypeInStr.replace(/[\[\]]/g, '');
    const eventType = cleanedStr.split(',').map(e => parseInt(e.trim())).filter(e => !isNaN(e));
    const query = `
        SELECT TOP ${batchSize}
        EVTLGUID as UniqueID,
        SRVDT as server_time,
        DEVDT as device_time,
        USRID as user_id,
        EVT as event_type,
        DEVUID as device_id
        FROM [${tableName}]
        WHERE EVTLGUID > @lastId
        AND USRID IS NOT NULL
        AND EVT IN (${eventType.join(',')})
        ORDER BY EVTLGUID ASC
        `;

    request.input('lastId', sql.VarChar, lastSyncId ? lastSyncId.toString() : '');
    const result = await request.query(query);
    const records = result.recordset;
    return records;
  } catch (error) {
    logger.error('Table name not found fetchValidPunches: ln 138', error.message)
    return [];
  }
}

const pushToAPI = async (payload) => {
  if (!payload) {
    return { success: true, successCount: 0, failedCount: 0, failed: [] };
  }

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

  // Count total records in the Darwinbox payload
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
          failed: [{ record: payload, error: lastError }]
        };
      }

      logger.warning(`[API-RETRY] Attempt ${attempt}/${MAX_RETRIES} | Status: ${status} | Message: ${lastError}, retrying in ${RETRY_DELAY_MS}ms...`);
      await delay(RETRY_DELAY_MS);
    }
  }
}

const syncAttendance = async () => {
  try {
    const now = new Date();
    const tableName = getTableName(now.getFullYear(), now.getMonth() + 1)
    logger.info('Table Name: ln 220', tableExists)

    //load the sync state for this specfic table
    const lastSyncId = loadSyncState(tableName)
    const exists = await tableExists(tableName);
    if (!exists) {
      logger.warn('table no exists')
      return;
    }

    // fetchign the record from the table
    const records = await fetchValidPunches(tableName, lastSyncId);
    if (records.length === 0) {
      logger.warn('NO data found from the database')
      return;
    }

    //find the max id
    const maxId = records[records.length - 1].UniqueID;
    // now saving the max ind before pushign all the data
    saveSyncState(tableName, maxId)

    const transformedData = {
      api_key: apiToken,
      attendance: records.reduce((acc, record) => {
        const time = record.device_time;
        const date = new Date(time * 1000);
        const formattedDateTime =
          date.getFullYear() + '-' +
          String(date.getMonth() + 1).padStart(2, '0') + '-' +
          String(date.getDate()).padStart(2, '0') + '-' +
          String(date.getHours()).padStart(2, '0') + '-' +
          String(date.getMinutes()).padStart(2, '0');

        const empid = String(record.user_id);
        if (!acc[empid]) {
          acc[empid] = [];
        }

        //add punch to employee array 
        acc[empid].push({
          id: String(record.UniqueID),
          timestamp: formattedDateTime,
          machineid: String(record.device_id),
          status: 1,
        });

        return acc;
      }, {})
    }

    const pushResult = await pushToAPI(transformedData)

    if (pushResult.success) {
      logger.success(`[AUTO-SYNC] Pushed ${pushResult.successCount} record(s) successfully.`);

      // Log per-employee attendance_status from API response
      const attendanceStatus = pushResult.apiResponse?.attendance_status || {};
      const empIds = Object.keys(attendanceStatus);
      if (empIds.length > 0) {
        logger.info(`[AUTO-SYNC] API Response: ${pushResult.apiResponse?.message || ''}`);
        empIds.forEach(empId => {
          const empResult = attendanceStatus[empId];
          const empStatus = empResult.status === 1 ? 'SUCCESS' : 'FAILED';
          logger.info(`[AUTO-SYNC]   Employee ${empId}: [${empStatus}] ${empResult.message || ''}`);
        });
      }
    } else {
      logger.warning(`[AUTO-SYNC] Failed to push ${pushResult.failedCount} record(s).`);
    }

  } catch (error) {
    console.log(error)
  }
  finally {
    isSyncing = false;
  }
}


//static folder 

app.use(express.static(path.join(basePath, 'frontend')));

//For React router support

app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(basePath, 'frontend', 'index.html'))
})

const start = async () => {
  try {

    // Health endpoint
    app.get('/health', (req, res) => {
      res.status(200).json({ status: 'OK', message: 'Server is running' });
    });

    // Status endpoint
    app.get('/status', (req, res) => {
      const syncStates = loadAllSyncState();
      res.status(200).json({
        status: 'running',
        tables: Object.keys(syncStates.tables || {})
      });
    });



    // License info endpoint
    app.get('/license-status', (req, res) => {
      const status = getLicenseStatus();
      res.status(200).json(status);
    });

    app.listen(PORT, () => {
      logger.checkpoint('Server started on port', + PORT);
    });


    //initialize the license system
    if (!isLicenseValid()) {
      const licenseStatus = getLicenseStatus();
      logger.error(`[APP-STARTUP] License Status: ${licenseStatus.status}`);
      logger.error(`[APP-STARTUP] Expiry Date: ${licenseStatus.expiryDate}`);
      logger.error('[APP-STARTUP] Exiting process...');
      process.exit(1);
    }

    // starting the program 

    await connectDB();
    const syncStates = loadAllSyncState();
    console.log('all stae loaded', syncStates)
    const cronSchedule = process.env.CORN_SCHEDULE || '*/5 * * * *';
    cron.schedule(cronSchedule, syncAttendance);
    await syncAttendance();



  } catch (error) {
    console.warn('Database connection failed, will retry on Schedule', error);
    const cronSchedule = process.env.CRON_SCHEDULE || '*/5 * * * *';
    cron.schedule(cronSchedule, syncAttendance)

  }
}

start();

