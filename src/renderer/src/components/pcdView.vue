<!-- <template>
        <el-upload
            class="upload-demo"
            drag
            :auto-upload="false"
            :http-request="() => {}"
            :before-upload="() => false"
            :on-change="FileUploadHandle"
            accept=".pcd"
            v-loading="loading"
            :disabled="isUploaded"
        >
            <el-icon class="el-icon--upload">
                <img draggable="false" :src="pcdImg" v-if="!isUploaded">
                <img draggable="false" v-else :src="success" alt="">
            </el-icon>
            <div class="el-upload__text" v-if="!isUploaded">
                拖拽 .pcd文件 到这 或 <em>点击上传</em>
            </div>
            <div class="el-upload__text" v-else>
                已上传成功
                <el-button type="primary" @click="isUploaded = false">重新上传</el-button>
            </div>
        </el-upload>

</template> -->

<template>
    <div style="" v-loading="loading">
        <el-divider style="" content-position="right">
            <!-- 进度条 -->
            <div v-if="uploadProgress > 0 && uploadProgress < 100" style="margin-bottom: 16px; padding: 0 20px;">
                <el-progress 
                    :percentage="uploadProgress" 
                    :status="uploadProgress === 100 ? 'success' : undefined"
                    :stroke-width="8"
                    :show-text="true"
                    :format="formatProgress"
                />
                <div style="text-align: center; margin-top: 8px; color: #606266; font-size: 14px;">
                    {{ progressText }}
                </div>
            </div>
            
            <el-upload
                :auto-upload="false"
                :http-request="() => {}"
                :before-upload="() => false"
                :on-change="FileUploadHandle"
                accept=".pcd"
                :disabled="loading"
            >
                <div class="el-upload__text" style="color:#409eff" v-if="!isUploaded">
                    <em>点击上传</em>
                </div>
                <div class="el-upload__text" style="color:#409eff" v-else>
                    <em>重新上传</em>
                </div>
            </el-upload>
        </el-divider>
    </div>
</template>

<script lang="ts" setup>
    import { type UploadProps, ElMessage, ElMessageBox } from 'element-plus'
    import {useThree} from './useThree'
    // import pcdImg from '@renderer/assets/img/点云图.png'
    // import success from '@renderer/assets/img/加载成功.png'
    import { ref } from 'vue'
    const isUploaded = ref(false)
    const loading = ref(false)
    const uploadProgress = ref(0)
    const progressText = ref('')
    const emit = defineEmits(['uploadedPcd'])
    
    // 进度格式化函数
    const formatProgress = (percentage: number) => {
        if (percentage < 80) return `处理中... ${percentage}%`
        if (percentage < 95) return `构建模型... ${percentage}%`
        return `完成中... ${percentage}%`
    }

    const FileUploadHandle: UploadProps['onChange'] = async (uploadFile) => {
        const file = uploadFile.raw;
        if (!file) return;

        // 检查文件大小
        const fileSizeMB = file.size / (1024 * 1024);
        console.log(`上传文件大小: ${fileSizeMB.toFixed(2)}MB`);
        
        // 大文件警告和处理策略提示
        if (fileSizeMB > 200) {
            ElMessage({
                message: `超大文件(${fileSizeMB.toFixed(1)}MB)，预计需要${Math.ceil(fileSizeMB/10)}秒...`,
                type: 'warning',
                duration: 5000
            });
        } else if (fileSizeMB > 100) {
            ElMessage({
                message: `大文件(${fileSizeMB.toFixed(1)}MB)，正在处理中，请耐心等待...`,
                type: 'warning',
                duration: 3000
            });
        }

        try {
            loading.value = true;
            uploadProgress.value = 0;
            progressText.value = '准备处理文件...';
            
            // 清理之前的对象
            if (isUploaded.value) {
                const pcd = useThree().scene.getObjectByName('pcdObject');
                if (pcd) {
                    useThree().scene.remove(pcd);
                    useThree().disposeObject(pcd); // 使用优化的清理函数
                    useThree().forceGarbageCollection(); // 建议垃圾回收
                }
            }

            const result = await useThree().handleFileChange(file);
            
            // 清理进度显示
            uploadProgress.value = 100;
            progressText.value = '加载完成！';
            setTimeout(() => {
                uploadProgress.value = 0;
                progressText.value = '';
            }, 2000);
            
            if (result === '加载成功' || result === '加载成功(降采样)' || result.includes('加载成功')) {
                const isDownsampled = result.includes('降采样');
                ElMessage({
                    message: isDownsampled 
                        ? `加载成功 (${fileSizeMB.toFixed(1)}MB，已降采样优化显示)`
                        : `加载成功 (${fileSizeMB.toFixed(1)}MB)`,
                    type: 'success',
                    duration: isDownsampled ? 4000 : 2000
                });
                isUploaded.value = true;
                emit('uploadedPcd', true);
            } else {
                ElMessage({
                    message: result,
                    type: 'error',
                    duration: 4000
                });
                isUploaded.value = false;
            }
        } catch (error) {
            console.error('文件上传处理失败:', error);
            
            // 检查是否为大文件错误
            if (error instanceof Error && (error as any).isLargeFileError) {
                const largeFileError = error as any;
                
                ElMessageBox.confirm(
                    `文件过大 (${largeFileError.fileSize.toFixed(2)}GB)，Electron环境无法处理。
                    \n\n建议解决方案:\n${largeFileError.suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n是否在浏览器中打开应用？`,
                    '文件过大',
                    {
                        confirmButtonText: '在浏览器中打开',
                        cancelButtonText: '取消',
                        type: 'warning',
                        customClass: 'large-file-dialog'
                    }
                ).then(async () => {
                    // 获取本地静态服务器地址
                    const browserUrl = await window.api.getWebServerUrl();
                    if (browserUrl) {
                        if ((window.electron as any).shell?.openExternal) {
                            (window.electron as any).shell.openExternal(browserUrl);
                        } else {
                            window.open(browserUrl);
                        }
                    } else {
                        ElMessage({
                            message: '无法启动Web服务器，请重试',
                            type: 'error',
                            duration: 3000
                        });
                    }
                }).catch(() => {
                    // 用户取消，不做任何操作
                });
            } else {
                ElMessage({
                    message: error instanceof Error ? error.message : '文件处理失败，请重试',
                    type: 'error',
                    duration: 5000
                });
            }
            isUploaded.value = false;
        } finally {
            loading.value = false;
            // 确保错误时也清理进度
            if (uploadProgress.value > 0 && uploadProgress.value < 100) {
                uploadProgress.value = 0;
                progressText.value = '';
            }
        }
    }



</script>

<style  scoped>
.upload-demo{
    width: 40vw;
    height: 50vh;
    background: white;
    display: flex;
    flex-direction: row-reverse;
    border-radius: 4px;
}
:deep(.el-upload){
    flex: 1;
}
:deep(.el-upload-list){
    overflow: auto;
}
:deep(.el-upload--text){
    height: 100%;
    flex: 2;
}
:deep(.el-upload-dragger){
    height: 100%;
    align-content: center;
}
:deep(.is-ready){
    display: none !important;
}

/* 大文件弹窗样式 */
:deep(.large-file-dialog) {
    max-width: 500px;
}
:deep(.large-file-dialog .el-message-box__message) {
    white-space: pre-line;
    line-height: 1.5;
    font-size: 14px;
}
:deep(.large-file-dialog .el-message-box__btns .el-button--primary) {
    background-color: #409EFF;
    border-color: #409EFF;
}
</style>