import { PCDLoader } from 'three/examples/jsm/loaders/PCDLoader.js';

onmessage = function (e) {
    const { data, isElectron } = e.data;  // 接收整个文件的 ArrayBuffer 和环境标识

    // 解析数据的函数
    const parseData = () => {
        try {
            const startTime = performance.now();
            
            const fileSizeGB = data.byteLength / (1024 * 1024 * 1024);
            
            // 仅在Electron环境下限制文件大小
            if (isElectron && fileSizeGB > 0.3) {
                throw new Error(`文件过大 (${fileSizeGB.toFixed(2)}GB)。建议使用浏览器版本或减小文件大小。`);
            }
            
            const loader = new PCDLoader();
            const pcdObject = loader.parse(data);
            
            const endTime = performance.now();
            
            // 检查数组长度限制
            const positionArray = pcdObject.geometry.attributes.position.array;
            const colorArray = pcdObject.geometry.attributes.color ? pcdObject.geometry.attributes.color.array : null;
            const count = pcdObject.geometry.attributes.position.count;
            
            // 初始化几何数据对象
            const geometryData = {};
            
            const MAX_ARRAY_LENGTH = Math.pow(2, 31) - 1;
            
            if (positionArray.length > MAX_ARRAY_LENGTH || (colorArray && colorArray.length > MAX_ARRAY_LENGTH)) {
                const sampleRatio = MAX_ARRAY_LENGTH / positionArray.length * 0.8;
                const sampleCount = Math.floor(count * sampleRatio);
                const step = Math.ceil(count / sampleCount);
                
                const sampledPositions = new Float32Array(sampleCount * 3);
                const sampledColors = colorArray ? new Float32Array(sampleCount * 3) : null;
                
                for (let i = 0, j = 0; i < count && j < sampleCount; i += step, j++) {
                    const idx = i * 3;
                    const sampledIdx = j * 3;
                    
                    sampledPositions[sampledIdx] = positionArray[idx];
                    sampledPositions[sampledIdx + 1] = positionArray[idx + 1];
                    sampledPositions[sampledIdx + 2] = positionArray[idx + 2];
                    
                    if (colorArray && sampledColors) {
                        sampledColors[sampledIdx] = colorArray[idx];
                        sampledColors[sampledIdx + 1] = colorArray[idx + 1];
                        sampledColors[sampledIdx + 2] = colorArray[idx + 2];
                    }
                }
                
                geometryData.positions = sampledPositions;
                geometryData.colors = sampledColors;
                geometryData.count = sampleCount;
                geometryData.originalCount = count;
                geometryData.sampled = true;
            } else {
                geometryData.positions = positionArray;
                geometryData.colors = colorArray;
                geometryData.count = count;
                geometryData.sampled = false;
            }
            postMessage({ 
                geometryData,
                success: true,
                parseTime: endTime - startTime
            });
        } catch (error) {
            postMessage({ 
                error: error.message || '解析失败',
                success: false
            });
        }
    };

    // 启动解析
    parseData();
};

onerror = function(error) {
    postMessage({ 
        error: 'Worker运行时错误: ' + error.message,
        success: false
    });
};