const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

// 读取Excel文件
const nutritionFile = path.join(__dirname, '../食材营养数据.xlsx');
const guidelinesFile = path.join(__dirname, '../疾病饮食指南.xlsx');
const indexHtmlPath = path.join(__dirname, '../index.html');

// 读取Excel数据
function readExcelData(filePath) {
    try {
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        return XLSX.utils.sheet_to_json(worksheet);
    } catch (error) {
        console.error(`读取Excel文件失败 ${filePath}:`, error);
        return [];
    }
}

// 处理食材营养数据
function processNutritionData(data) {
    const foodCategories = {
        '水果': '水果',
        '蔬菜': '蔬菜',
        '肉类': '蛋白质',
        '鱼类': '蛋白质',
        '蛋类': '蛋白质',
        '豆类': '蛋白质',
        '谷物': '主食',
        '薯类': '主食',
        '乳制品': '乳制品',
        '坚果': '油脂',
        '油脂': '油脂'
    };

    // 添加调试信息，查看数据结构
    if (data.length > 0) {
        console.log('Excel数据结构示例:', JSON.stringify(data[0], null, 2));
        console.log('Excel数据列名:', Object.keys(data[0]));
    }

    return data.map((row, index) => {
        // 使用Excel中实际的列名
        const foodName = row['食材名称（中文）'] || row['食材名称'] || `食材${index + 1}`;
        
        // 映射食材分类到系统分类
        let category = '其他';
        const foodCategory = row['食材分类'] || '';
        if (foodCategory.includes('水果')) category = '水果';
        else if (foodCategory.includes('蔬菜')) category = '蔬菜';
        else if (foodCategory.includes('肉') || foodCategory.includes('蛋') || foodCategory.includes('鱼') || foodCategory.includes('虾') || foodCategory.includes('贝')) category = '蛋白质';
        else if (foodCategory.includes('豆') || foodCategory.includes('制品')) category = '蛋白质';
        else if (foodCategory.includes('谷') || foodCategory.includes('米') || foodCategory.includes('面') || foodCategory.includes('薯')) category = '主食';
        else if (foodCategory.includes('奶') || foodCategory.includes('乳')) category = '乳制品';
        else if (foodCategory.includes('油') || foodCategory.includes('脂') || foodCategory.includes('坚果')) category = '油脂';
        
        return {
            id: index + 16, // 从16开始，避免与现有ID冲突
            name: foodName,
            category: category,
            calories: parseFloat(row['热量（kcal/100g）']) || 0,
            carbs: parseFloat(row['碳水化合物（g/100g）']) || 0,
            protein: parseFloat(row['蛋白质（g/100g）']) || 0,
            fat: parseFloat(row['脂肪（g/100g）']) || 0,
            fiber: 0, // Excel中没有膳食纤维数据
            image: `emoji:${foodName.charAt(0)}`
        };
    });
}

// 处理疾病饮食指南
function processGuidelinesData(data) {
    // 假设Excel列名：疾病名称,推荐食材,禁忌食材,饮食原则
    return data.reduce((acc, row) => {
        const disease = {
            name: row['疾病名称'] || '',
            recommendedFoods: row['推荐食材'] ? row['推荐食材'].split('、').map(f => f.trim()) : [],
            forbiddenFoods: row['禁忌食材'] ? row['禁忌食材'].split('、').map(f => f.trim()) : [],
            principles: row['饮食原则'] || ''
        };
        
        if (disease.name) {
            acc.push(disease);
        }
        
        return acc;
    }, []);
}

// 读取现有的index.html文件
function readIndexHtml() {
    try {
        return fs.readFileSync(indexHtmlPath, 'utf8');
    } catch (error) {
        console.error('读取index.html失败:', error);
        return '';
    }
}

// 更新index.html文件，替换所有食材数据
function updateFoodDatabase(htmlContent, newFoods) {
    // 查找foodDatabase数组的结束位置
    const foodDbRegex = /const foodDatabase = \[([\s\S]*?)\];/;
    const match = htmlContent.match(foodDbRegex);
    
    if (!match) {
        console.error('未找到foodDatabase数组');
        return htmlContent;
    }
    
    // 构建新的食材数据字符串
    const newFoodsStr = newFoods.map(food => `
      {
        id: ${food.id},
        name: '${food.name}',
        category: '${food.category}',
        calories: ${food.calories},
        carbs: ${food.carbs},
        protein: ${food.protein},
        fat: ${food.fat},
        fiber: ${food.fiber},
        image: '${food.image}'
      }`).join(',');
    
    // 创建新的foodDatabase数组
    const updatedFoodDb = `const foodDatabase = [${newFoodsStr}
    ];`;
    
    return htmlContent.replace(foodDbRegex, updatedFoodDb);
}

// 更新index.html文件，添加疾病饮食指南
function updateDiseaseGuidelines(htmlContent, guidelines) {
    // 查找AI助手相关代码位置
    const aiAssistantRegex = /const aiAssistant = \{[\s\S]*?\};/;
    const match = htmlContent.match(aiAssistantRegex);
    
    if (!match) {
        console.error('未找到aiAssistant对象');
        return htmlContent;
    }
    
    // 创建疾病指南对象字符串
    const guidelinesStr = `
    // 疾病饮食指南
    const diseaseGuidelines = ${JSON.stringify(guidelines, null, 2)};
    
    // 根据用户疾病获取饮食建议
    function getDietaryGuidelinesForDisease(diseaseName) {
        return diseaseGuidelines.find(guide => 
            guide.name.toLowerCase().includes(diseaseName.toLowerCase())
        );
    }
    
    // 检查食物是否适合特定疾病
    function isFoodSuitableForDisease(foodName, diseaseName) {
        const guideline = getDietaryGuidelinesForDisease(diseaseName);
        if (!guideline) return null;
        
        const isRecommended = guideline.recommendedFoods.some(food => 
            foodName.toLowerCase().includes(food.toLowerCase())
        );
        
        const isForbidden = guideline.forbiddenFoods.some(food => 
            foodName.toLowerCase().includes(food.toLowerCase())
        );
        
        if (isForbidden) return false;
        if (isRecommended) return true;
        return null; // 不确定
    }`;
    
    // 在aiAssistant对象之前添加疾病指南代码
    return htmlContent.replace(aiAssistantRegex, guidelinesStr + '\n\n' + match[0]);
}

// 更新AI助手的systemPrompt，添加疾病饮食指南支持
function updateAISystemPrompt(htmlContent) {
    const systemPromptRegex = /systemPrompt:\s*`([\s\S]*?)`/;
    const match = htmlContent.match(systemPromptRegex);
    
    if (!match) {
        console.error('未找到systemPrompt');
        return htmlContent;
    }
    
    const existingPrompt = match[1];
    const additionalPrompt = `

    特别注意：
    1. 如果用户有特定疾病（如糖尿病、高血压等），请根据diseaseGuidelines提供相应的饮食建议
    2. 推荐适合该疾病的食物，避免推荐禁忌食物
    3. 针对不同人群（儿童、孕妇、老年人等）提供相应的营养建议
    4. 当用户询问食物时，可以检查isFoodSuitableForDisease函数来判断是否适合特定疾病`;
    
    const updatedPrompt = existingPrompt + additionalPrompt;
    
    return htmlContent.replace(systemPromptRegex, `systemPrompt: \`${updatedPrompt}\``);
}

// 更新添加餐食的函数，支持疾病检查
function updateAddMealFunction(htmlContent) {
    const addMealRegex = /async function addMeal\(mealType, foodId, portionSize = 1\) \{[\s\S]*?\}/;
    const match = htmlContent.match(addMealRegex);
    
    if (!match) {
        console.error('未找到addMeal函数');
        return htmlContent;
    }
    
    const originalFunction = match[0];
    
    // 在添加餐食前检查是否适合用户疾病
    const checkCode = `    // 获取食物信息
    
    // 检查用户是否有疾病信息（这里可以根据实际情况从userData中获取）
    const userDisease = currentUser ? currentUser.disease : null;
    if (userDisease && isFoodSuitableForDisease(food.name, userDisease) === false) {
        alert('⚠️ 注意：' + food.name + '不适合' + userDisease + '患者食用');
        // 可以选择return来阻止添加，或者继续添加但显示警告
    } else if (userDisease && isFoodSuitableForDisease(food.name, userDisease) === true) {
        console.log('✅ ' + food.name + '适合' + userDisease + '患者食用');
    }`;
    
    const updatedFunction = originalFunction.replace(
        '    // 获取食物信息',
        checkCode
    );
    
    return htmlContent.replace(addMealRegex, updatedFunction);
}

// 主函数
function main() {
    console.log('开始处理Excel数据...');
    
    // 读取和处理数据
    const nutritionData = readExcelData(nutritionFile);
    const guidelinesData = readExcelData(guidelinesFile);
    
    const newFoods = processNutritionData(nutritionData);
    const guidelines = processGuidelinesData(guidelinesData);
    
    console.log(`成功处理 ${newFoods.length} 种食材`);
    console.log(`成功处理 ${guidelines.length} 种疾病饮食指南`);
    
    // 读取并更新index.html
    let htmlContent = readIndexHtml();
    
    htmlContent = updateFoodDatabase(htmlContent, newFoods);
    htmlContent = updateDiseaseGuidelines(htmlContent, guidelines);
    htmlContent = updateAISystemPrompt(htmlContent);
    htmlContent = updateAddMealFunction(htmlContent);
    
    // 保存更新后的文件
    try {
        fs.writeFileSync(indexHtmlPath, htmlContent, 'utf8');
        console.log('✅ index.html已成功更新');
        console.log('✅ 食材数据已添加到食物数据库');
        console.log('✅ 疾病饮食指南已添加到应用中');
        console.log('✅ AI助手已更新，支持特定人群饮食建议');
    } catch (error) {
        console.error('❌ 保存index.html失败:', error);
    }
}

// 运行主函数
main();
