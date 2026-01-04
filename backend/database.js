const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 创建数据库连接
const dbPath = path.join(__dirname, 'nutrition.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('数据库连接失败:', err.message);
    } else {
        console.log('成功连接到SQLite数据库');
        initializeDatabase();
    }
});

// 初始化数据库表
function initializeDatabase() {
    // 创建用户表
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            verified BOOLEAN DEFAULT FALSE,
            dailyCalorieTarget INTEGER DEFAULT 2000,
            dailyCarbsTarget INTEGER DEFAULT 250,
            dailyProteinTarget INTEGER DEFAULT 100,
            dailyFatTarget INTEGER DEFAULT 67,
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) {
            console.error('创建用户表失败:', err.message);
        } else {
            console.log('用户表创建成功');
        }
    });

    // 创建餐食记录表
    db.run(`
        CREATE TABLE IF NOT EXISTS meal_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId INTEGER NOT NULL,
            mealType TEXT NOT NULL, -- breakfast, lunch, dinner, snack
            foodName TEXT NOT NULL,
            calories REAL NOT NULL,
            carbs REAL DEFAULT 0,
            protein REAL DEFAULT 0,
            fat REAL DEFAULT 0,
            portionSize REAL DEFAULT 1,
            portionUnit TEXT DEFAULT '份',
            date DATE DEFAULT CURRENT_DATE,
            FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
        )
    `, (err) => {
        if (err) {
            console.error('创建餐食表失败:', err.message);
        } else {
            console.log('餐食表创建成功');
        }
    });

    // 创建营养数据统计表（可选，用于快速查询）
    db.run(`
        CREATE TABLE IF NOT EXISTS nutrition_stats (
            userId INTEGER PRIMARY KEY,
            currentCalories REAL DEFAULT 0,
            currentCarbs REAL DEFAULT 0,
            currentProtein REAL DEFAULT 0,
            currentFat REAL DEFAULT 0,
            lastUpdated DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
        )
    `, (err) => {
        if (err) {
            console.error('创建营养统计表失败:', err.message);
        } else {
            console.log('营养统计表创建成功');
        }
    });
}

module.exports = db;
