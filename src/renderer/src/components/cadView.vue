<template>
    <div style="" v-loading="loading">
        <el-divider style="" content-position="right">
            <el-upload
                :auto-upload="false"
                :http-request="() => {}"
                :before-upload="() => false"
                :on-change="FileUploadHandle"
                accept=".dxf,.dwg"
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
    import { ref } from 'vue'
    import { type UploadProps, ElMessage, ElMessageBox } from 'element-plus'
    import {useThree} from './useThree'
    // import dxfImg from '@renderer/assets/img/平面图.png'
    // import success from '@renderer/assets/img/加载成功.png'
    const isUploaded = ref(false)
    const loading = ref(false)
    const emit = defineEmits(['uploadedDxf'])
    const FileUploadHandle: UploadProps['onChange'] = async (uploadFile) => {
        loading.value = true
        try {
            const file = uploadFile.raw;
            const ans = await useThree().handleFileChange(file as any)
            if(ans === '加载成功'){
                ElMessage({
                    message: '加载成功',
                    type: 'success',
                })
                isUploaded.value = true
                emit('uploadedDxf', true)
            }else{
                ElMessage({
                    message:ans ,
                    type: 'error',
                })
            }
        } catch (error) {
            console.error('文件上传处理失败:', error);
            
            // 检查是否为大文件错误
            if (error instanceof Error && (error as any).isLargeFileError) {
                const largeFileError = error as any;
                
                ElMessageBox.confirm(
                    `文件过大 (${largeFileError.fileSize.toFixed(2)}GB)，Electron环境无法处理。\n\n建议解决方案:\n${largeFileError.suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n是否在浏览器中打开应用？`,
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
        } finally {
            loading.value = false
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
</style>
