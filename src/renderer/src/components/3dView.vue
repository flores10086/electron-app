<template>
  <div v-loading="loading" :element-loading-text="loadingText" element-loading-background="rgba(255, 255, 255, 0.8)">
    <el-divider style="" content-position="right">
      <el-upload
        :auto-upload="false"
        :http-request="() => {}"
        :before-upload="() => false"
        :before-remove="handleFileRemove"
        :on-change="handleFileChange"
      >
        <div class="el-upload__text" style="color:#409eff">
          <em>点击上传全景图片</em>
        </div>
      </el-upload>
      
      <!-- 编辑全景图按钮 -->
    </el-divider>

    
    <div class="uploadfileList" v-if="fileList.length > 0">
      <div v-for="(file, index) in fileList" :key="file.uid" class="uploadfile-item" @click="setMainScene(index)">
        <img :src="file.url" alt="file.name" class="file-image" />
        <span class="file-type" v-if="index === mainSceneIndex">主场景</span>
        <span class="file-name">{{ file.name }}</span>
        <el-button class="file-del-btn" @click.stop="handleFileRemove(file)">删除</el-button>
      </div>
      <el-button 
        v-if="fileList.length > 0" 
        type="primary" 
        @click="generateAllPanorama"
        :loading="loading"
        style="margin: 10px;"
      >
        <el-icon><View /></el-icon>
        <span v-if="!loading">编辑全景图 ({{ fileList.length }}张)</span>
        <span v-else>{{ loadingText }}</span>
      </el-button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { type UploadProps, UploadUserFile, ElMessage } from 'element-plus'
import { UploadPanorama, loadXMLDoc, UpdateVR } from '@renderer/utils/VR/vr'
import { View } from '@element-plus/icons-vue'
import { useStore } from 'vuex'

const store = useStore()
const emit = defineEmits(['uploadedVrView','refreshVR'])

// 接收来自父组件的提取图片
const props = defineProps({
  extractedImages: {
    type: Array,
    default: () => []
  }
})

const height150 = ref(false)

const fileList = ref<UploadUserFile[]>([])
const loading = ref(false)
const loadingText = ref('正在处理...')
const uploaded = ref(false)
const mainVRPath = ref<string | undefined>()
const mainSceneIndex = ref(0)

// 监听来自父组件的提取图片，合并到文件列表中
watch(() => props.extractedImages, (newImages: any[]) => {
  // 清空现有列表中来自视频提取的图片（保留手动上传的图片）
  fileList.value = fileList.value.filter(file => !file.name.includes('_') || !file.name.includes('s.jpg'))
  
  // 添加新的提取图片
  newImages.forEach((image, index) => {
    if (!fileList.value.some(f => f.name === image.name)) {
      fileList.value.push({
        name: image.name,
        url: image.url,
        uid: Date.now() + index
      } as UploadUserFile)
    }
  })
  
  if (fileList.value.length > 0) {
    height150.value = true
    // 如果当前主场景索引超出范围，重置为0
    if (mainSceneIndex.value >= fileList.value.length) {
      mainSceneIndex.value = 0
    }
  }
}, { deep: true, immediate: true })

// ------------------- 核心逻辑拆分 -------------------

// 读取文件为 Base64
const readFileAsBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = (err) => reject(err)
  })
}

// 上传主全景图
const uploadMainPanorama = async (base64: string, fileName: string) => {
  loadingText.value = `正在上传主全景图: ${fileName}...`
  const userAccount = 'zhouqj'
  const ans = await UploadPanorama({ UserAccount: userAccount, PanoramaImage: base64 }) as any
  if (ans.code != 1) throw new Error(ans.msg)

  // 生成基础 XML
  loadingText.value = `正在生成主场景XML配置...`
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

  // 设置路径
  mainVRPath.value = ID
  store.dispatch('updateMsg', ID)
  
  return { mainVRPath: ID }
}

// 上传热点图
const uploadHotspotPanorama = async (base64: string, file: { name: string }, mainPath: string) => {
  const ans = await UploadPanorama({ UserAccount: 'zhouqj', PanoramaImage: base64 }) as any
  if (ans.code != "1") throw new Error(ans.msg)

  // 拼接 krpano 场景 XML
  const Url = ans.PanoramaAddr
  const urlParts = Url.split('/')
  const name = urlParts[urlParts.length - 2]
  const ID = Url.substring(0, Url.lastIndexOf('/'))

  const _XML = await loadXMLDoc('http://127.0.0.1/' + mainPath + '/tour.xml')
  const _str = new XMLSerializer().serializeToString(_XML)
  const _www = _str.split('<scene')
  _www[_www.length - 1] = _www[_www.length - 1].replace('</krpano>', '')

  const data = `
    <scene name="_${name}" title="${file.name}" onstart="activatespot(90)" 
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
  const res = await UpdateVR(mainPath + '/tour.xml', wwwStr) as any
  if (res.code != 1) throw new Error(res.msg)
}

// 文件变化处理 - 只添加到列表，不立即处理
const handleFileChange: UploadProps['onChange'] = async (uploadFile) => {
  height150.value = true
  const file = uploadFile.raw
  if (!file) return
  if (fileList.value.some(f => f.name === file.name)) {
    ElMessage({ message: '场景名不可重复，请修改后上传！', type: 'warning' })
    return
  }
  
  try {
    const base64 = await readFileAsBase64(file)
    fileList.value.push({ name: file.name, url: base64 })
    ElMessage({ message: '图片已添加到列表', type: 'success' })
  } catch (err: any) {
    ElMessage({ message: err.message || '图片添加失败', type: 'error' })
  }
}

// 获取图片的Base64数据（处理URL和Base64两种格式）
const getImageBase64 = async (url: string): Promise<string> => {
  // 如果已经是Base64格式，直接返回
  if (url.startsWith('data:')) {
    return url
  }
  
  // 如果是URL，需要获取并转换为Base64
  const response = await fetch(url)
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(blob)
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = (err) => reject(err)
  })
}

// 批量生成全景图
const generateAllPanorama = async () => {
  if (fileList.value.length === 0) {
    ElMessage({ message: '请先上传图片', type: 'warning' })
    return
  }

  loading.value = true
  
  try {
    console.log('123123')
    // 用户选择的图片作为主场景图
    loadingText.value = '正在上传主全景图...'
    const mainFile = fileList.value[mainSceneIndex.value]
    const mainImageBase64 = await getImageBase64(mainFile.url!)
    const mainPanorama = await uploadMainPanorama(mainImageBase64, mainFile.name)
    
    // 处理热点图片（除了主场景之外的所有图片）
    let hotspotCount = 0
    const totalHotspots = fileList.value.length - 1
    
    if (totalHotspots > 0) {
      for (let i = 0; i < fileList.value.length; i++) {
        if (i === mainSceneIndex.value) continue // 跳过主场景
        hotspotCount++
        loadingText.value = `正在上传热点图 ${hotspotCount}/${totalHotspots}: ${fileList.value[i].name}...`
        const hotspotFile = fileList.value[i]
        const hotspotImageBase64 = await getImageBase64(hotspotFile.url!)
        await uploadHotspotPanorama(hotspotImageBase64, { name: hotspotFile.name }, mainPanorama.mainVRPath)
      }
    }
    
    loadingText.value = '正在完成全景图生成...'
    uploaded.value = true
    emit('uploadedVrView', true)
    emit('refreshVR')
    ElMessage({ message: '所有全景图生成完成', type: 'success' })
  } catch (err: any) {
    ElMessage({ message: err.message || '生成全景图失败', type: 'error' })
  } finally {
    loading.value = false
    loadingText.value = '正在处理...'
  }
}

// 设置主场景
const setMainScene = (index: number) => {
  mainSceneIndex.value = index
  ElMessage({ message: `已设置"${fileList.value[index].name}"为主场景`, type: 'success' })
}

const handleFileRemove = async (uploadFile) => {
  // 如果还没有生成全景图，直接从列表中删除
  if (!uploaded.value) {
    const removedIndex = fileList.value.findIndex(f => f.name === uploadFile.name)
    fileList.value = fileList.value.filter(f => f.name !== uploadFile.name)
    
    // 调整主场景索引
    if (removedIndex < mainSceneIndex.value) {
      mainSceneIndex.value--
    } else if (removedIndex === mainSceneIndex.value && fileList.value.length > 0) {
      mainSceneIndex.value = 0 // 如果删除的是主场景，重置为第一个
    }
    
    if(fileList.value.length == 0){
      height150.value = false
      mainSceneIndex.value = 0
    }
    ElMessage({ message: '删除成功', type: 'success' })
    return
  }

  // 如果已经生成了全景图，需要从XML中删除对应场景
  try {
    const XML = await loadXMLDoc('http://127.0.0.1/' + mainVRPath.value + '/tour.xml')
    const str = new XMLSerializer().serializeToString(XML)
    const www = str.split('<scene')
    www[www.length - 1] = www[www.length - 1].replace('</krpano>', '')
    var XmlString = ''
    XmlString = www[0]
    for (var i = 1; i < www.length; i++) {
      if(www[i].includes(uploadFile.name))continue;
      var XmlString = XmlString + '<scene' + www[i]
    }
    XmlString += '</krpano>'
    const wwwStr = btoa(unescape(encodeURIComponent(XmlString)))
    const _res = await UpdateVR(mainVRPath.value + '/tour.xml', wwwStr) as any
    if (_res.code != 1) throw new Error(_res.msg)
    
    const removedIndex = fileList.value.findIndex(f => f.name === uploadFile.name)
    fileList.value = fileList.value.filter(f => f.name !== uploadFile.name)
    
    // 调整主场景索引
    if (removedIndex < mainSceneIndex.value) {
      mainSceneIndex.value--
    } else if (removedIndex === mainSceneIndex.value && fileList.value.length > 0) {
      mainSceneIndex.value = 0 // 如果删除的是主场景，重置为第一个
    }
    
    if(fileList.value.length == 0){
      uploaded.value = false
      height150.value = false
      mainSceneIndex.value = 0
    }
    ElMessage({ message: '删除成功', type: 'success' })
    emit('refreshVR')
  } catch (error) {
    ElMessage({ message: '删除失败', type: 'error' })
  }
}


</script>

<style scoped>


:deep(.el-upload) { flex: 1; }
:deep(.el-upload-list) { display:none; }
:deep(.el-upload--text) { height: 100%; flex: 2; }
:deep(.el-upload-dragger) { height: 100%; align-content: center; }
:deep(.is-ready) { display: none !important; }
/* :deep(.el-upload-list--picture){
  box-sizing: border-box;
  overflow: auto;
  display: flex;
  flex-direction: row;
  gap:10px;
  position: absolute;
  left: -30vw;
  width: 35vw;
  }
:deep(.el-upload-list__item){
  overflow: clip;
  width:200px;
} */
:deep(.el-icon--close-tip){
  display: none;
}

.height150{
  height: 170px;
}
.uploadfileList{
  display: flex;
  flex-direction: row;
  align-items: flex-end;
}
.uploadfile-item{
  position: relative;
  display: flex;
  align-items:center;
  gap:10px;
  margin:0 0 10px 10px;
  width:150px;
  height:100px;
  overflow: hidden;
  border-radius: 5px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.uploadfile-item:hover{
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0,0,0,0.2);
}
.file-image{
  width: 150px;
  height: 100px;
}    
.file-name{
  position: absolute;
  bottom:5px;
  left:5px;
  right:5px;
  color:white;
  background: rgba(0,0,0,0.7);
  padding: 3px 5px;
  border-radius: 3px;
  font-size: 10px;
  line-height: 1.2;
  word-break: break-all;
  word-wrap: break-word;
  max-width: calc(100% - 10px);
  max-height: 40px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}
.file-type{
  position: absolute;
  top:5px;
  left:5px;
  color:white;
  background: rgba(64, 158, 255, 0.9);
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 9px;
  font-weight: bold;
  z-index: 2;
  max-width: 50px;
  text-align: center;
}
.file-del-btn{
  position: absolute;
  top:5px;
  right:5px;
  color:white;
  background: rgba(0, 0, 0, 0.5);
  padding: 0px 5px;
  border-radius: 3px;
  font-size: 9px;
  border: none;
  cursor: pointer;
  z-index: 2;
  height: 17px;
}
.file-del-btn:hover{
  background: rgba(220, 53, 69, 1);
}
:deep(.el-loading-mask){
  background-color: rgba(255, 255, 255, 0.8) !important;
}
:deep(.el-loading-spinner) {
  color: #409eff !important;
}
:deep(.el-loading-text) {
  color: #409eff !important;
  font-weight: 500;
}
:deep(.el-loading-spinner .circular) {
  animation: loading-rotate 2s linear infinite !important;
}
@keyframes loading-rotate {
  100% {
    transform: rotate(360deg);
  }
}
</style>
