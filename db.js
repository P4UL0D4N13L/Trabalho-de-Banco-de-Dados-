require('dotenv').config();
const mysql = require('mysql2/promise');

// A senha fica no servidor (arquivo .env), nunca no HTML.
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'projetos_universitarios',
    waitForConnections: true,
    connectionLimit: 10
});

module.exports = pool;
