<template>
    <el-tabs v-model="activeName" class="demo-tabs" :stretch="true">
        <el-tab-pane label="编辑页面" name="edit" class="ViewContainer">

            <div v-show="handelEditVR" class="demo-tabs editView" style="">
                <!-- 视频转图片功能 -->
                <div class="uploadTitle">
                    视频转图片
                    <span v-if="extractedImagesCount > 0" class="extracted-count">
                        (已提取 {{ extractedImagesCount }} 张图片)
                    </span>
                </div>
                <div class="video-processor" v-loading="videoLoading">
                    <el-form :model="form" label-width="120px" label-position="left"  style="margin: 0 30px;">
                        <el-form-item label="视频文件路径:">
                            <el-input 
                                v-model="videoPath"
                                placeholder="请输入视频文件的完整本地路径,例如: C:\path\to\video.insv"
                                clearable
                                style="width: 500px;"
                            />
                        </el-form-item>
                        
                        <el-form-item label="截取时间点 (秒):" style="display: flex; align-items: center;">
                            <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
                                <el-input-number
                                    v-model="timeSeconds"
                                    placeholder="输入秒数，例如: 30"
                                    :min="0"
                                    :step="1"
                                    :precision="0"
                                    style="width: 500px;"
                                />
                                <em @click="processVideo" style="color:#409eff;cursor: pointer; font-style: normal;margin-right: 10px;">
                                    提取图片
                                </em>
                            </div>
                        </el-form-item>
                    </el-form>
                </div>

                <div class="uploadTitle">
                    上传全景图
                    <el-tag
                        :type="uploadedVRView ? 'success':'warning'"
                        disable-transitions
                        effect="dark"
                        class="modelFont"
                        size="small"
                        >{{ uploadedVRView ? '✔':' ! '}}
                    </el-tag>

                </div>
                <view3d :extracted-images="imageList" @uploadedVrView="uploadedVrView" @refreshVR="refreshVR"/>
            
                <div class="uploadTitle">
                    上传点云图
                    <el-tag
                        :type="uploadPcdObject ? 'success':'warning'"
                        disable-transitions
                        effect="dark"
                        class="modelFont"
                        size="small"
                        >{{ uploadPcdObject ? '✔':' ! '}}
                    </el-tag>
                </div>
                <pcdView @uploadedPcd="uploadedPcd"/>
                <div class="uploadTitle">
                    上传平面图
                    <el-tag
                        :type="uploadDxfObject ? 'success':'warning'"
                        disable-transitions
                        effect="dark"
                        class="modelFont"
                        size="small"
                        >{{ uploadDxfObject ? '✔':' ! '}}
                    </el-tag>
                </div>
                <cadView @uploadedDxf="uploadedDxf"/>
                <el-button v-if="uploadedVRView" class="myButton" size="large" type="primary" @click="handelEditVR = false">编辑全景图</el-button>
                
            </div>

            <!-- <el-tabs v-show="false" tab-position="left" v-model="activeName1" class="demo-tabs" :stretch="true" style="z-index:100;border: 1px solid rgba(0, 0, 0, 0.3);box-shadow: 5px 5px 10px rgba(0, 0, 0, 0.3);">
                <el-tab-pane name="vrView" class="ViewContainer">
                    

                    
                </el-tab-pane>
                <el-tab-pane name="pcdView" class="ViewContainer">
                    <template #label>
                        <span class="custom-tabs-label">
                            <span>上传点云图</span>
                            <!== <el-tag
                                :type="uploadPcdObject ? 'success':'warning'"
                                disable-transitions
                                effect="dark"
                                class="modelFont"
                                size="small"
                                >{{ uploadPcdObject ? '✔':' ! '}}
                            </el-tag> ==>
                        </span>
                    </template>
                    <pcdView @uploadedPcd="uploadedPcd"/>
                </el-tab-pane>
                <el-tab-pane name="cadView" class="ViewContainer">
                    <template #label>
                        <span class="custom-tabs-label">
                            <span>上传平面图</span>
                            <!== <el-tag
                               :type="uploadDxfObject ? 'success':'warning'"
                                disable-transitions
                                effect="dark"
                                class="modelFont"
                                size="small"
                                >{{ uploadDxfObject ? '✔':' ! '}}
                            </el-tag> ==>
                        </span>
                    </template>
                    <cadView @uploadedDxf="uploadedDxf"/>
                </el-tab-pane>
                
            </el-tabs> -->

            <iframe v-if="shouldShowIframe" id="vrIframe" :src="iframeSrc" style="top:0px;left:0px;width:100%;height:100%;position:absolute;cursor:pointer;"></iframe>
            
            <span v-show="!handelEditVR" @click="handelEditVR = true" class="myspan">场景编辑</span>

        </el-tab-pane>
        <el-tab-pane label="查看页面" name="view" class="ViewContainer">
            <viewModel/>
        </el-tab-pane>
    </el-tabs>

</template>

<script lang="ts" setup>
    import {computed, ref, reactive} from 'vue'
    import { ElMessage } from 'element-plus'

    import view3d from '@renderer/components/3dView.vue'
    import pcdView from '@renderer/components/pcdView.vue'
    import cadView from '@renderer/components/cadView.vue'
    import viewModel from '@renderer/components/viewModel.vue'
    import { GetPanoramImage } from '@renderer/utils/VR/vr'
    import { local_service } from '@renderer/utils/web_services'
    import {useStore} from "vuex";

    const store = useStore()
    const vrViewPath = computed(() => store.getters.getMsg)
    
    // 计算iframe的src地址
    const iframeSrc = computed(() => {
        if (vrViewPath.value) {
            // 用户已上传全景图，使用用户的路径
            return `http://127.0.0.1/${vrViewPath.value}/iHouseTemplate.html`
        } else {
            // 用户未上传全景图，使用默认的VRTemplate
            return ``
        }
    })
    
    // 计算是否显示iframe
    const shouldShowIframe = computed(() => {
        return vrViewIsShow.value || !uploadedVRView.value
    })

    const activeName = ref('edit')
    // const activeName1 = ref('vrView')

    const handelEditVR = ref(true)
    
    const uploadedVRView = ref(false)
    const uploadDxfObject = ref(false)
    const uploadPcdObject = ref(false)

    const vrViewIsShow = ref(false)

    // 视频转图片功能相关
    const videoPath = ref('')
    const timeSeconds = ref<number | null>(null)
    const videoLoading = ref(false)
    const imageList = ref<Array<{name: string, url: string, imagePath: string}>>([])
    const extractedImagesCount = ref(0)
    
    const form = reactive({
        videoPath: '',
        timeSeconds: null
    })


    const processVideo = async () => {
        if (!videoPath.value.trim()) {
            ElMessage.warning('请输入视频文件路径')
            return
        }
        
        if (timeSeconds.value === null || timeSeconds.value < 0) {
            ElMessage.warning('请输入有效的时间秒数')
            return
        }

        videoLoading.value = true
        
        try {
            console.log('视频文件路径:', videoPath.value)
            console.log('截取时间点:', timeSeconds.value, '秒')

            const res = await GetPanoramImage({
                file: videoPath.value,
                second: timeSeconds.value.toString()
            }) as any
            
            console.log('处理结果:', res)
            
            // 如果服务器返回成功，将图片添加到列表中
            if (res.code === '1' && res.image) {
                const imageUrl = `${local_service}${res.image}`
                const imageName = `${videoPath.value.split('\\').pop() || 'video'}_${timeSeconds.value}s.jpg`
                
                // 添加到图片列表
                imageList.value.push({
                    name: imageName,
                    url: imageUrl,
                    imagePath: res.image
                })
                
                extractedImagesCount.value = imageList.value.length
                ElMessage.success('图片提取成功，已添加到列表')
            } else {
                ElMessage.error(res.msg)
            }
        } catch (error) {
            console.error('处理视频时出错:', error)
            ElMessage.error('视频处理出错，请稍后重试')
        } finally {
            videoLoading.value = false
        }
    }

    const uploadedVrView = (msg:boolean) => {
        uploadedVRView.value = true
        vrViewIsShow.value = msg
    }
    const uploadedPcd = () =>{
        uploadPcdObject.value = true
    }
    const uploadedDxf = () =>{
        uploadDxfObject.value = true
    }
    // 刷新全景
    const refreshVR = () => {
        // 获取iframe元素
        var iframe = document.getElementById('vrIframe') as any;
        if(iframe){
            var currentSrc = iframe?.src;
            iframe.src = '';
            iframe.src = currentSrc;
        }
    }
</script>

<style scoped>
.uploadTitle{
    margin: 5px 0;
    color: #409eff;
    font-weight: 500;
    flex-shrink: 0;
}

.extracted-count {
    color: #67c23a;
    font-size: 14px;
    font-weight: normal;
    margin-left: 10px;
}

.demo-tabs{
    background: white;
}
.ViewContainer{
    height: 100%;
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    /* position:relative; */
}
.modelFont{
    margin:auto;
    width: 20px;
    border-radius:50%;
    margin-left: 10px;
}
.myspan{
    position: absolute;
    display: inline-block;
    font-size: 12px;
    height: 30px;
    line-height: 30px;
    background-color: #4F4F4F;
    border-radius: 3px;
    top: 218px;
    right: 29px;
    width: 90px;
    cursor: pointer;
    text-align: center;
}
.myspan:hover{
    background-color: #2A2A27;
    cursor: pointer;
}

.myButton{
    margin-top: auto;
    align-self: flex-end;
    margin-right: 10px;
    margin-bottom: 10px;
    flex-shrink: 0;
}
.el-tabs--top {
    height: 100%;
    width: 100%;
}

:deep(.el-tabs--left){
    background: white;
    border-radius: 5px;
}
:deep(.el-tabs__header){
    background-color: #ffffff;
}
.editView{
    height: 70vh;
    width: 55vw;
    max-height: 80vh;
    z-index:100;
    border: 1px solid rgba(0, 0, 0, 0.3);
    box-shadow: 5px 5px 10px rgba(0, 0, 0, 0.3);
    display: flex;
    flex-direction: column;
    position: relative;
    overflow-y: auto;
    padding: 30px;
    box-sizing: border-box;
}

.video-processor {
    /* padding: 10px; */
    margin: 5px 0;
    /* border: 1px solid #e0e0e0; */
    border-radius: 5px;
    /* background-color: #fafafa; */
    flex-shrink: 0;
}
:deep(.el-form-item__content){
    /* justify-content: flex-end; */
}
</style>
