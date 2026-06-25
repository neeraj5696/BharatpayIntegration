const sql = require('mssql');
const env = require('dotenv');
env.config();


//check if the table exists in biostar

const tableExists = async (tableName) => {

    const request = (await getPool()).request();
    request.input('TableName', sql.VarChar, tableName);
    const result = await request.query(`
            SELECT TABLE_NAME
            FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_TYPE = 'BASE TABLE'
            AND TABLE_NAME = @TableName
            `)

    return result.recordset.length > 0

   

}
// Generate the table name according to the biostar table

const getTableName = (year, month) => {

    // month table format "MM"
    const monthStr = String(month).padStart(2, '0')
    return `T_LG${year}${monthStr}`
}

// DB  connection
let pool = null;
const connectDB = async () => {
    try {
        if (pool && pool.connected) {
            return pool
        }
        pool = await new sql.ConnectionPool(config).connect();
        pool.on('error', err =>
            console.log('pool error', err.message)
        )
        return pool;
    }
    catch (error) {
        console.error('Database conneted failed', error);
        throw error
    }
}

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    port: parseInt(process.env.DB_PORT),
    options: {
        encrypt: true,
        trustServerCertificate: true,
    },
    pool: {
        max: 10,
        min: 2,
        idleTimeoutMillis: 30000,
    }

}

const getPool = async () => {
    if (pool && pool.connected) return pool
    return connectDB()
}

module.exports = {
    getTableName, tableExists, connectDB,getPool
}