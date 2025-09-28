<template>
    <div class="video-processor">
        <el-form :model="form" label-width="120px" label-position="left" v-loading="loading">
            <el-form-item label="视频文件路径:">
                <el-input 
                    v-model="videoPath"
                    placeholder="请输入视频文件的完整路径"
                    clearable
                />
            </el-form-item>
            
            <el-form-item label="截取时间点 (秒):">
                <el-input-number
                    v-model="timeSeconds"
                    placeholder="输入秒数，例如: 30"
                    :min="0"
                    :step="0.1"
                    :precision="1"
                    style="width: 100%"
                />
            </el-form-item>
            
            <el-form-item>
                <el-button type="success" @click="processVideo">
                    <el-icon><Picture /></el-icon>
                    提取图片
                </el-button>
                <el-button type="primary" @click="generatePanorama" :disabled="imageList.length === 0">
                    <el-icon><View /></el-icon>
                    编辑全景图
                </el-button>
                <el-button type="warning" @click="clearImages" :disabled="imageList.length === 0">
                    清空图片
                </el-button>
            </el-form-item>
        </el-form>

        <!-- 图片预览列表 -->
        <div class="image-list" v-if="imageList.length > 0">
            <h4>已提取的图片 ({{ imageList.length }}张)</h4>
            <div class="image-grid">
                <div v-for="(image, index) in imageList" :key="index" class="image-item">
                    <img :src="image.url" :alt="image.name" class="image-preview" />
                    <div class="image-info">
                        <span class="image-name">{{ image.name }}</span>
                        <span class="image-type">{{ index === 0 ? '主场景' : '热点' }}</span>
                    </div>
                    <el-button class="remove-btn" size="small" @click="removeImage(index)">删除</el-button>
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { ref, reactive } from 'vue'
    import { ElMessage } from 'element-plus'
    import { Picture, View } from '@element-plus/icons-vue'
    import { GetPanoramImage, UploadPanorama, loadXMLDoc, UpdateVR } from '@renderer/utils/VR/vr'
    import { local_service } from '@renderer/utils/web_services'

    const videoPath = ref('')
    const timeSeconds = ref<number | null>(null)
    const loading = ref(false)
    const imageList = ref<Array<{name: string, url: string, imagePath: string}>>([])
    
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

        loading.value = true
        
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
                
                ElMessage.success('图片提取成功，已添加到列表')
            } else {
                ElMessage.error('视频处理失败')
            }
        } catch (error) {
            console.error('处理视频时出错:', error)
            ElMessage.error('视频处理出错，请稍后重试')
        } finally {
            loading.value = false
        }
    }

    // 生成全景图
    const generatePanorama = async () => {
        if (imageList.value.length === 0) {
            ElMessage.warning('请先提取图片')
            return
        }

        loading.value = true
        
        try {
            // 第一张图片作为主场景图
            const mainImage = imageList.value[0]
            const mainImageBase64 = await fetchImageAsBase64(mainImage.url)
            
            // 上传主全景图
            const mainPanorama = await uploadMainPanorama(mainImageBase64, mainImage.name)
            
            // 处理热点图片
            for (let i = 1; i < imageList.value.length; i++) {
                const hotspotImage = imageList.value[i]
                const hotspotImageBase64 = await fetchImageAsBase64(hotspotImage.url)
                await uploadHotspotPanorama(hotspotImageBase64, hotspotImage.name, mainPanorama.mainVRPath)
            }
            
            ElMessage.success('全景图生成完成')
        } catch (error) {
            console.error('生成全景图时出错:', error)
            ElMessage.error('全景图生成失败')
        } finally {
            loading.value = false
        }
    }

    // 获取图片并转换为Base64
    const fetchImageAsBase64 = async (imageUrl: string): Promise<string> => {
        const response = await fetch(imageUrl)
        const blob = await response.blob()
        return new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.readAsDataURL(blob)
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = (err) => reject(err)
        })
    }

    // 上传主全景图
    const uploadMainPanorama = async (base64: string, fileName: string) => {
        const userAccount = 'zhouqj'
        const ans = await UploadPanorama({ UserAccount: userAccount, PanoramaImage: base64 }) as any
        if (ans.code != 1) throw new Error(ans.msg)

        // 生成基础 XML
        const Url = ans.PanoramaAddr
        const urlParts = Url.split('/')
        const name = urlParts[urlParts.length - 2]
        const ID = Url.substring(0, Url.lastIndexOf('/'))
        const urlDOM = 'http://127.0.0.1/' + ID + '/tour.xml'

        const XML = await loadXMLDoc(urlDOM)
        const str = new XMLSerializer().serializeToString(XML)

        let www = str.split('<scene');
        www[www.length - 1] = www[www.length - 1].replace('</krpano>', '');
        const data = `
            <scene name="_${name}" title="${fileName}" onstart="activatespot(90)" 
              thumburl="http://127.0.0.1/${ID}/panos/mobile_f.jpg" lat="" lng="" heading="">
              <view hlookat="0" vlookat="0" fovtype="MFOV" fov="120" maxpixelzoom="2.0" fovmin="70" fovmax="140" limitview="auto" />
              <image>
                <cube url="http://127.0.0.1/${ID}/panos/mobile_%s.jpg" />
                <mobile>
                  <cube url="http://127.0.0.1/${ID}/panos/mobile_%s.jpg" />
                </mobile>
              </image>
            </scene>
        `
        var XmlString = '';
        XmlString += www[0];

        XmlString += data + '</krpano>';
        const wwwStr = btoa(unescape(encodeURIComponent(XmlString)))
        const res = await UpdateVR(ID + '/tour.xml', wwwStr) as any
        if (res.code != 1) throw new Error(res.msg)

        return { mainVRPath: ID }
    }

    // 上传热点图
    const uploadHotspotPanorama = async (base64: string, fileName: string, mainVRPath: string) => {
        const ans = await UploadPanorama({ UserAccount: 'zhouqj', PanoramaImage: base64 }) as any
        if (ans.code != "1") throw new Error(ans.msg)

        // 拼接 krpano 场景 XML
        const Url = ans.PanoramaAddr
        const urlParts = Url.split('/')
        const name = urlParts[urlParts.length - 2]
        const ID = Url.substring(0, Url.lastIndexOf('/'))

        const _XML = await loadXMLDoc('http://127.0.0.1/' + mainVRPath + '/tour.xml')
        const _str = new XMLSerializer().serializeToString(_XML)
        const _www = _str.split('<scene')
        _www[_www.length - 1] = _www[_www.length - 1].replace('</krpano>', '')

        const data = `
          <scene name="_${name}" title="${fileName}" onstart="activatespot(90)" 
            thumburl="http://127.0.0.1/${ID}/panos/mobile_f.jpg" lat="" lng="" heading="">
            <view hlookat="0" vlookat="0" fovtype="MFOV" fov="120" maxpixelzoom="2.0" fovmin="70" fovmax="140" limitview="auto" />
            <image>
              <cube url="http://127.0.0.1/${ID}/panos/mobile_%s.jpg" />
              <mobile>
                <cube url="http://127.0.0.1/${ID}/panos/mobile_%s.jpg" />
              </mobile>
            </image>
          </scene>
        `
        
        var XmlString = _www[0]
        for (var i = 1; i < _www.length; i++) {
            XmlString = XmlString + '<scene' + _www[i]
        }
        XmlString += data + '</krpano>'
        
        const wwwStr = btoa(unescape(encodeURIComponent(XmlString)))
        const res = await UpdateVR(mainVRPath + '/tour.xml', wwwStr) as any
        if (res.code != 1) throw new Error(res.msg)
    }

    // 移除图片
    const removeImage = (index: number) => {
        imageList.value.splice(index, 1)
        ElMessage.success('图片已移除')
    }

    // 清空所有图片
    const clearImages = () => {
        imageList.value = []
        ElMessage.success('已清空所有图片')
    }
</script>

<style scoped>
.video-processor {
    padding: 20px;
    max-width: 800px;
}

.image-list {
    margin-top: 20px;
}

.image-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 15px;
    margin-top: 10px;
}

.image-item {
    position: relative;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    overflow: hidden;
    background: #f9f9f9;
}

.image-preview {
    width: 100%;
    height: 120px;
    object-fit: cover;
    display: block;
}

.image-info {
    padding: 8px;
    background: rgba(0, 0, 0, 0.7);
    color: white;
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.image-name {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    margin-right: 8px;
}

.image-type {
    font-size: 10px;
    background: #409eff;
    padding: 2px 6px;
    border-radius: 4px;
    white-space: nowrap;
}

.remove-btn {
    position: absolute;
    top: 5px;
    right: 5px;
    padding: 4px 8px;
    font-size: 12px;
}
</style>