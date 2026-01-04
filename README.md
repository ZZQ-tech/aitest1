# 蕊蕊饮食管理系统

一个基于 Node.js + Express + SQLite 的饮食热量管理应用，帮助用户追踪每日营养摄入，实现健康饮食管理。

## 功能特点

- 用户注册/登录系统
- 每日热量和营养素追踪（碳水化合物、蛋白质、脂肪）
- 餐食记录管理（早餐、午餐、晚餐、零食）
- 营养数据可视化（进度环、图表）
- 用户个人目标设置
- 数据持久化存储

## 技术栈

### 前端
- HTML5
- Tailwind CSS（通过 CDN）
- Chart.js（数据可视化）
- Font Awesome（图标）

### 后端
- Node.js
- Express.js
- SQLite3（数据库）
- bcrypt（密码加密）
- express-session（会话管理）
- cors（跨域支持）
- xlsx（Excel 数据处理）

## 项目结构

```
html_artifact/
├── index.html              # 主应用页面
├── 404.html                # 错误页面
├── backend/
│   ├── app.js             # Express 服务器主文件
│   ├── database.js        # 数据库配置和初始化
│   ├── package.json       # 依赖管理
│   └── processExcelData.js # Excel 数据处理脚本
├── .gitignore             # Git 忽略配置
└── README.md              # 项目说明文档
```

## 安装和运行

### 前置要求

- Node.js（建议 v14 或更高版本）
- npm（Node.js 包管理器）

### 安装步骤

1. 克隆或下载项目

2. 进入后端目录并安装依赖：
```bash
cd backend
npm install
```

3. 启动后端服务：
```bash
node app.js
```
服务器将在 `http://localhost:3000` 启动

4. 在浏览器中打开 `index.html` 文件

## API 接口

### 用户认证
- `POST /api/login` - 用户登录
- `POST /api/register` - 用户注册
- `POST /api/logout` - 用户登出
- `GET /api/user` - 获取当前用户信息
- `POST /api/reset-password` - 重置密码

### 营养数据
- `GET /api/nutrition/:userId` - 获取用户营养数据
- `PUT /api/nutrition/:userId` - 保存用户营养数据
- `POST /api/meal` - 添加餐食记录
- `PUT /api/meal/:id` - 更新餐食记录
- `DELETE /api/meal/:id` - 删除餐食记录

### 食物数据
- `GET /api/foods` - 获取食物列表
- `GET /api/foods/:id` - 获取食物详情

## 数据库结构

### users 表
- id: 用户 ID
- name: 用户名
- email: 邮箱
- password: 加密密码
- verified: 邮箱验证状态
- dailyCalorieTarget: 每日热量目标
- dailyCarbsTarget: 每日碳水化合物目标
- dailyProteinTarget: 每日蛋白质目标
- dailyFatTarget: 每日脂肪目标

### meal_items 表
- id: 餐食记录 ID
- userId: 用户 ID
- mealType: 餐食类型（breakfast/lunch/dinner/snack）
- foodName: 食物名称
- calories: 热量
- carbs: 碳水化合物
- protein: 蛋白质
- fat: 脂肪
- portionSize: 份量大小
- portionUnit: 份量单位
- image: 食物图片
- date: 日期

### foods 表
- id: 食物 ID
- name: 食物名称
- calories: 热量
- carbs: 碳水化合物
- protein: 蛋白质
- fat: 脂肪
- image: 食物图片

## 开发说明

### 添加新功能

1. 在 `backend/app.js` 中添加新的 API 路由
2. 在 `index.html` 中添加对应的前端界面和逻辑
3. 更新数据库结构（如需要）

### 数据库初始化

首次运行时，`database.js` 会自动创建必要的数据库表。

### Excel 数据导入

使用 `processExcelData.js` 脚本可以从 Excel 文件导入食物数据：
```bash
node processExcelData.js
```

## 注意事项

- 本项目使用 SQLite 数据库，数据存储在 `nutrition.db` 文件中
- 请勿将 `nutrition.db` 文件上传到 GitHub
- 生产环境请修改 `app.js` 中的 session secret 和数据库配置
- 建议使用环境变量管理敏感信息

## 许可证

MIT License

## 作者

蕊蕊饮食管理团队

## 更新日志

### v1.0.0
- 初始版本发布
- 实现基本的用户认证和营养追踪功能
