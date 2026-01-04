const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcrypt');
const db = require('./database');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 配置中间件
app.use(cors({
    origin: ['http://localhost:8000', 'http://localhost:8080', 'http://localhost:8081'], // 允许前端访问的端口
    credentials: true // 允许发送凭证
}));
app.use(express.json()); // 解析JSON请求体
app.use(session({
    secret: 'your-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false, // 开发环境使用false，生产环境使用true
        maxAge: 24 * 60 * 60 * 1000 // 会话过期时间：24小时
    }
}));

// 静态文件服务（可选，用于提供前端文件）
app.use(express.static(path.join(__dirname, '../')));

// 辅助函数：密码加密
async function hashPassword(password) {
    const salt = await bcrypt.genSalt(10);
    return await bcrypt.hash(password, salt);
}

// 辅助函数：验证密码
async function verifyPassword(password, hashedPassword) {
    return await bcrypt.compare(password, hashedPassword);
}

// 辅助函数：生成唯一ID（用于旧数据迁移）
function generateId() {
    return Date.now();
}

// API路由

// 用户认证相关路由

// 登录
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    
    try {
        // 查询用户
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (!user) {
                return res.status(401).json({ success: false, message: '用户不存在' });
            }
            
            // 验证密码
            const isValid = await verifyPassword(password, user.password);
            if (!isValid) {
                return res.status(401).json({ success: false, message: '密码错误' });
            }
            
            // 检查邮箱验证状态
            if (!user.verified) {
                return res.status(403).json({ success: false, message: '邮箱未验证' });
            }
            
            // 登录成功，保存会话
            req.session.userId = user.id;
            
            // 返回用户信息（不包含密码）
            const { password: _, ...userData } = user;
            res.json({ success: true, user: userData });
        });
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 注册
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    
    try {
        // 检查邮箱是否已存在
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, existingUser) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (existingUser) {
                return res.status(400).json({ success: false, message: '该邮箱已被注册' });
            }
            
            // 加密密码
            const hashedPassword = await hashPassword(password);
            
            // 创建新用户
            const newUser = {
                name,
                email,
                password: hashedPassword,
                verified: true, // 简化版，直接设置为已验证
                dailyCalorieTarget: 2000,
                dailyCarbsTarget: 250,
                dailyProteinTarget: 100,
                dailyFatTarget: 67
            };
            
            // 插入数据库
            db.run(
                'INSERT INTO users (name, email, password, verified, dailyCalorieTarget, dailyCarbsTarget, dailyProteinTarget, dailyFatTarget) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [newUser.name, newUser.email, newUser.password, newUser.verified, newUser.dailyCalorieTarget, newUser.dailyCarbsTarget, newUser.dailyProteinTarget, newUser.dailyFatTarget],
                function(err) {
                    if (err) {
                        return res.status(500).json({ success: false, message: '创建用户失败' });
                    }
                    
                    // 返回用户信息（不包含密码）
                    const { password: _, ...userData } = newUser;
                    userData.id = this.lastID;
                    
                    // 初始化营养统计数据
                    db.run('INSERT INTO nutrition_stats (userId) VALUES (?)', [this.lastID]);
                    
                    res.json({ success: true, user: userData });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 退出登录
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ success: false, message: '退出登录失败' });
        }
        res.json({ success: true, message: '退出登录成功' });
    });
});

// 密码重置
app.post('/api/reset-password', async (req, res) => {
    const { email, newPassword } = req.body;
    
    try {
        // 查询用户
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (!user) {
                return res.status(401).json({ success: false, message: '用户不存在' });
            }
            
            // 加密新密码
            const hashedPassword = await hashPassword(newPassword);
            
            // 更新密码
            db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, user.id], (err) => {
                if (err) {
                    console.error('密码更新失败:', err);
                    return res.status(500).json({ success: false, message: '密码更新失败' });
                }
                
                res.json({ success: true, message: '密码重置成功' });
            });
        });
    } catch (error) {
        console.error('密码重置失败:', error);
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 获取当前用户信息
app.get('/api/user', (req, res) => {
    const userId = req.session.userId;
    
    if (!userId) {
        return res.status(401).json({ success: false, message: '未登录' });
    }
    
    db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
        if (err) {
            return res.status(500).json({ success: false, message: '数据库错误' });
        }
        
        if (!user) {
            return res.status(404).json({ success: false, message: '用户不存在' });
        }
        
        // 返回用户信息（不包含密码）
        const { password: _, ...userData } = user;
        res.json({ success: true, user: userData });
    });
});

// 营养数据相关路由

// 获取用户营养数据（支持指定日期）
app.get('/api/nutrition/:userId', (req, res) => {
    const { userId } = req.params;
    // 获取查询参数中的日期，默认为今天
    const requestedDate = req.query.date || new Date().toISOString().split('T')[0];
    
    // 验证用户权限（简化版，仅检查会话）
    if (req.session.userId && req.session.userId != userId) {
        return res.status(403).json({ success: false, message: '无权限访问其他用户数据' });
    }
    
    try {
        // 查询用户信息
        db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (!user) {
                return res.status(404).json({ success: false, message: '用户不存在' });
            }
            
            // 查询指定日期餐食记录
            db.all(
                'SELECT * FROM meal_items WHERE userId = ? AND date = ?',
                [userId, requestedDate],
                (err, mealItems) => {
                    if (err) {
                        return res.status(500).json({ success: false, message: '数据库错误' });
                    }
                    
                    // 计算总营养摄入
                    let totalCalories = 0;
                    let totalCarbs = 0;
                    let totalProtein = 0;
                    let totalFat = 0;
                    
                    // 按餐食类型分组
                    const meals = {
                        breakfast: [],
                        lunch: [],
                        dinner: [],
                        snack: []
                    };
                    
                    mealItems.forEach(item => {
                        totalCalories += item.calories;
                        totalCarbs += item.carbs || 0;
                        totalProtein += item.protein || 0;
                        totalFat += item.fat || 0;
                        
                        // 添加到对应餐食类型
                        if (meals[item.mealType]) {
                            meals[item.mealType].push({
                                id: item.id,
                                name: item.foodName,
                                calories: item.calories,
                                macros: {
                                    carbs: item.carbs || 0,
                                    protein: item.protein || 0,
                                    fat: item.fat || 0
                                },
                                portionSize: item.portionSize,
                                portionUnit: item.portionUnit,
                                image: item.image // 添加image字段
                            });
                        }
                    });
                    
                    // 返回营养数据
                    res.json({
                        success: true,
                        data: {
                            date: requestedDate,
                            currentCalories: totalCalories,
                            targetCalories: user.dailyCalorieTarget,
                            macros: {
                                carbs: totalCarbs,
                                protein: totalProtein,
                                fat: totalFat
                            },
                            targetMacros: {
                                carbs: user.dailyCarbsTarget,
                                protein: user.dailyProteinTarget,
                                fat: user.dailyFatTarget
                            },
                            meals: meals
                        }
                    });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 保存用户营养数据（长期保存）
app.put('/api/nutrition/:userId', (req, res) => {
    const { userId } = req.params;
    const { data } = req.body;
    
    // 验证用户权限
    if (req.session.userId && req.session.userId != userId) {
        return res.status(403).json({ success: false, message: '无权限修改其他用户数据' });
    }
    
    try {
        // 查询用户是否存在
        db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (!user) {
                return res.status(404).json({ success: false, message: '用户不存在' });
            }
            
            // 获取当前日期
            const today = new Date().toISOString().split('T')[0];
            
            // 如果有meals数据，保存到餐食记录表
            if (data.meals) {
                // 开启事务
                db.serialize(() => {
                    db.run('BEGIN TRANSACTION');
                    
                    try {
                        // 删除今天的所有餐食记录（避免重复）
                        db.run('DELETE FROM meal_items WHERE userId = ? AND date = ?', [userId, today], (err) => {
                            if (err) {
                                throw new Error('删除旧记录失败');
                            }
                            
                            // 准备插入新记录
                            const stmt = db.prepare(
                                'INSERT INTO meal_items (userId, mealType, foodName, calories, carbs, protein, fat, portionSize, portionUnit, image, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                            );
                            
                            let itemCount = 0;
                            let totalItems = 0;
                            
                            // 计算总项目数
                            Object.values(data.meals).forEach(mealType => {
                                totalItems += mealType.length;
                            });
                            
                            // 插入所有餐食项目
                            Object.entries(data.meals).forEach(([mealType, items]) => {
                                items.forEach(item => {
                                    stmt.run([
                                        userId,
                                        mealType,
                                        item.name,
                                        item.calories,
                                        item.macros.carbs || 0,
                                        item.macros.protein || 0,
                                        item.macros.fat || 0,
                                        item.portionSize || 1,
                                        item.portionUnit || '份',
                                        item.image || null,
                                        today
                                    ], (err) => {
                                        if (err) {
                                            throw new Error('插入餐食记录失败');
                                        }
                                        
                                        itemCount++;
                                        
                                        // 所有项目处理完成
                                        if (itemCount === totalItems) {
                                            stmt.finalize();
                                            
                                            // 更新营养统计
                                            updateNutritionStats(userId);
                                            
                                            // 提交事务
                                            db.run('COMMIT', () => {
                                                res.json({
                                                    success: true,
                                                    message: '用户数据长期保存成功',
                                                    data: {
                                                        savedItems: itemCount,
                                                        date: today
                                                    }
                                                });
                                            });
                                        }
                                    });
                                });
                            });
                            
                            // 如果没有餐食项目，直接提交事务
                            if (totalItems === 0) {
                                db.run('COMMIT', () => {
                                    res.json({
                                        success: true,
                                        message: '用户数据长期保存成功',
                                        data: {
                                            savedItems: 0,
                                            date: today
                                        }
                                    });
                                });
                            }
                        });
                    } catch (error) {
                        // 回滚事务
                        db.run('ROLLBACK');
                        return res.status(500).json({ success: false, message: '保存数据失败: ' + error.message });
                    }
                });
            } else {
                res.json({
                    success: true,
                    message: '用户数据长期保存成功（无餐食数据）',
                    data: {
                        savedItems: 0,
                        date: today
                    }
                });
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误: ' + error.message });
    }
});

// 添加餐食记录
app.post('/api/meal', (req, res) => {
    const userId = req.session.userId;
    const { mealType, foodName, calories, macros, portionSize = 1, portionUnit = '份', image } = req.body;
    
    if (!userId) {
        return res.status(401).json({ success: false, message: '未登录' });
    }
    
    try {
        // 计算实际营养值（考虑份量）
        const actualCalories = calories * portionSize;
        const actualCarbs = (macros?.carbs || 0) * portionSize;
        const actualProtein = (macros?.protein || 0) * portionSize;
        const actualFat = (macros?.fat || 0) * portionSize;
        
        // 插入餐食记录
        db.run(
            'INSERT INTO meal_items (userId, mealType, foodName, calories, carbs, protein, fat, portionSize, portionUnit, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [userId, mealType, foodName, actualCalories, actualCarbs, actualProtein, actualFat, portionSize, portionUnit, image],
            function(err) {
                if (err) {
                    return res.status(500).json({ success: false, message: '添加餐食失败' });
                }
                
                // 更新营养统计
                updateNutritionStats(userId);
                
                res.json({
                    success: true,
                    message: '餐食添加成功',
                    data: {
                        id: this.lastID,
                        name: foodName,
                        calories: actualCalories,
                        macros: {
                            carbs: actualCarbs,
                            protein: actualProtein,
                            fat: actualFat
                        },
                        portionSize: portionSize,
                        portionUnit: portionUnit,
                        image: image
                    }
                });
            }
        );
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 更新餐食记录
app.put('/api/meal/:id', (req, res) => {
    const userId = req.session.userId;
    const { id } = req.params;
    const { portionSize } = req.body;
    
    if (!userId) {
        return res.status(401).json({ success: false, message: '未登录' });
    }
    
    try {
        // 查询原餐食记录
        db.get('SELECT * FROM meal_items WHERE id = ? AND userId = ?', [id, userId], (err, meal) => {
            if (err) {
                return res.status(500).json({ success: false, message: '数据库错误' });
            }
            
            if (!meal) {
                return res.status(404).json({ success: false, message: '餐食记录不存在' });
            }
            
            // 计算单份营养值
            const baseCalories = meal.calories / meal.portionSize;
            const baseCarbs = meal.carbs / meal.portionSize;
            const baseProtein = meal.protein / meal.portionSize;
            const baseFat = meal.fat / meal.portionSize;
            
            // 计算新的营养值
            const newCalories = baseCalories * portionSize;
            const newCarbs = baseCarbs * portionSize;
            const newProtein = baseProtein * portionSize;
            const newFat = baseFat * portionSize;
            
            // 更新餐食记录
            db.run(
                'UPDATE meal_items SET calories = ?, carbs = ?, protein = ?, fat = ?, portionSize = ? WHERE id = ? AND userId = ?',
                [newCalories, newCarbs, newProtein, newFat, portionSize, id, userId],
                (err) => {
                    if (err) {
                        return res.status(500).json({ success: false, message: '更新餐食失败' });
                    }
                    
                    // 更新营养统计
                    updateNutritionStats(userId);
                    
                    res.json({
                        success: true,
                        message: '餐食更新成功',
                        data: {
                            id: id,
                            name: meal.foodName,
                            calories: newCalories,
                            macros: {
                                carbs: newCarbs,
                                protein: newProtein,
                                fat: newFat
                            },
                            portionSize: portionSize,
                            portionUnit: meal.portionUnit
                        }
                    });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 删除餐食记录
app.delete('/api/meal/:id', (req, res) => {
    const userId = req.session.userId;
    const { id } = req.params;
    
    if (!userId) {
        return res.status(401).json({ success: false, message: '未登录' });
    }
    
    try {
        // 删除餐食记录
        db.run(
            'DELETE FROM meal_items WHERE id = ? AND userId = ?',
            [id, userId],
            function(err) {
                if (err) {
                    return res.status(500).json({ success: false, message: '删除餐食失败' });
                }
                
                if (this.changes === 0) {
                    return res.status(404).json({ success: false, message: '餐食记录不存在' });
                }
                
                // 更新营养统计
                updateNutritionStats(userId);
                
                res.json({ success: true, message: '餐食删除成功' });
            }
        );
    } catch (error) {
        res.status(500).json({ success: false, message: '服务器错误' });
    }
});

// 辅助函数：更新营养统计数据
function updateNutritionStats(userId) {
    const today = new Date().toISOString().split('T')[0];
    
    // 查询今日总营养摄入
    db.get(
        `SELECT 
            SUM(calories) as totalCalories, 
            SUM(carbs) as totalCarbs, 
            SUM(protein) as totalProtein, 
            SUM(fat) as totalFat 
         FROM meal_items 
         WHERE userId = ? AND date = ?`,
        [userId, today],
        (err, result) => {
            if (err) {
                console.error('更新营养统计失败:', err.message);
                return;
            }
            
            const { totalCalories = 0, totalCarbs = 0, totalProtein = 0, totalFat = 0 } = result;
            
            // 更新或插入营养统计数据
            db.run(
                `INSERT INTO nutrition_stats (userId, currentCalories, currentCarbs, currentProtein, currentFat, lastUpdated)
                 VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                 ON CONFLICT(userId) DO UPDATE SET
                     currentCalories = excluded.currentCalories,
                     currentCarbs = excluded.currentCarbs,
                     currentProtein = excluded.currentProtein,
                     currentFat = excluded.currentFat,
                     lastUpdated = excluded.lastUpdated`,
                [userId, totalCalories, totalCarbs, totalProtein, totalFat],
                (err) => {
                    if (err) {
                        console.error('保存营养统计失败:', err.message);
                    }
                }
            );
        }
    );
}

// 数据迁移路由（用于将旧localStorage数据迁移到数据库）
app.post('/api/migrate', async (req, res) => {
    const { userData, userId: oldUserId } = req.body;
    
    try {
        // 创建新用户（如果不存在）
        const newUserId = generateId();
        const password = await hashPassword('default123'); // 默认密码
        
        // 插入用户数据
        db.run(
            'INSERT OR IGNORE INTO users (id, name, email, password, verified, dailyCalorieTarget, dailyCarbsTarget, dailyProteinTarget, dailyFatTarget) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [newUserId, '迁移用户', `user_${newUserId}@example.com`, password, true, 
             userData.targetCalories || 2000, 
             userData.targetMacros?.carbs || 250, 
             userData.targetMacros?.protein || 100, 
             userData.targetMacros?.fat || 67],
            (err) => {
                if (err) {
                    return res.status(500).json({ success: false, message: '创建用户失败' });
                }
                
                // 迁移餐食数据
                const today = new Date().toISOString().split('T')[0];
                let count = 0;
                
                // 遍历所有餐食类型
                for (const [mealType, items] of Object.entries(userData.meals || {})) {
                    items.forEach(item => {
                        db.run(
                            'INSERT INTO meal_items (userId, mealType, foodName, calories, carbs, protein, fat, portionSize, portionUnit, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                            [newUserId, mealType, item.name, item.calories, 
                             item.macros?.carbs || 0, item.macros?.protein || 0, item.macros?.fat || 0,
                             item.portionSize || 1, item.portionUnit || '份', today],
                            (err) => {
                                if (err) {
                                    console.error('迁移餐食数据失败:', err.message);
                                } else {
                                    count++;
                                }
                            }
                        );
                    });
                }
                
                // 更新营养统计
                updateNutritionStats(newUserId);
                
                // 返回迁移结果
                res.json({
                    success: true,
                    message: '数据迁移成功',
                    userId: newUserId,
                    password: 'default123', // 返回默认密码
                    migratedCount: count
                });
            }
        );
    } catch (error) {
        res.status(500).json({ success: false, message: '数据迁移失败', error: error.message });
    }
});

// 健康检查路由
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: '营养管家API服务运行正常' });
});

// 404错误处理中间件
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, '../404.html'));
});

// 启动服务器
app.listen(PORT, () => {
    console.log(`营养管家后端服务启动在 http://localhost:${PORT}`);
});
