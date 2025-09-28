<script setup lang="ts">
// 导入Vue相关功能
import { ref, onMounted, onUnmounted,computed } from 'vue';
import { useStore } from 'vuex'
// 导入Three.js核心库
import * as THREE from 'three';
// 导入性能监测工具
import Stats from 'stats.js';
// 导入轨道控制器
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {useThree} from './useThree'

import dxfImg from '@renderer/assets/img/a3.png'
import pcdImg from '@renderer/assets/img/a1.png'
import vrImg from '@renderer/assets/img/a2.png'
import { ElMessage } from 'element-plus';

let renderer: THREE.WebGLRenderer;    // 渲染器
let controls: any;                    // 轨道控制器
let stats: Stats;                     // 性能统计
let animationId: number;              // 动画帧ID

const targetPosition = ref( new THREE.Vector3(2500, 2500, 2500));
const ifMove = ref(false)
const { scene, camera, gui } = useThree();
const store = useStore()
const vrViewPath = computed(() => store.getters.getMsg)

const vrShow = ref(false)

/**
 * 窗口大小变化时调整渲染器
 */
function resize() {
  if (!renderer || !camera) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}
/**
 * 动画循环函数
 */
 function animate() {
  controls && controls.update();  // 更新控制器

  if (ifMove.value ) {
    // 距离足够近就不再计算

    if(camera.position.distanceTo(targetPosition.value) > 0.01){
      camera.position.lerp(targetPosition.value, 0.05);
    }
    else {
      ifMove.value = false;
      camera.position.set(targetPosition.value.x, targetPosition.value.y,targetPosition.value.z)
    }
  }

  renderer.render(scene, camera); // 渲染场景
  stats && stats.update();        // 更新性能统计
  animationId = requestAnimationFrame(animate); // 继续下一帧
}

/**
 * 组件挂载时初始化Three.js场景
 */
onMounted(() => {
  // 获取容器元素
  const container = document.getElementById('container');
  if (!container) return;
  
  scene.background = new THREE.Color(0x1a1a1a);
  // scene.add(groundGrid);
  
  // 初始化渲染器
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  // 初始化轨道控制器
  // @ts-ignore
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 100, 0);
  controls.rotateSpeed = 2;
  controls.zoomSpeed = 1;
  controls.panSpeed = 0.4;
  controls.dynamicDampingFactor = 0.15;
  controls.keys = [65, 83, 68]; 
  controls.addEventListener('change', () => renderer.render(scene, camera));
  
  // 添加窗口大小变化监听
  window.addEventListener('resize', resize);
  
  // 初始化性能统计
  stats = new Stats();
  stats.dom.className = 'statsDom'
  stats.dom.style = ''
  stats.dom.style.position = 'absolute';
  stats.dom.style.bottom = '0px';
  document.getElementById("canvas")?.appendChild(stats.dom);
  
  // 启动渲染循环
  animate();
});

/**
 * 组件卸载时清理资源
 */
onUnmounted(() => {
  // 移除事件监听
  window.removeEventListener('resize', resize);
  
  // 停止动画循环
  if (animationId) cancelAnimationFrame(animationId);
  
  // 清理3D对象
  const { disposeObject, forceGarbageCollection } = useThree();
  const pcdObj = scene.getObjectByName('pcdObject');
  const dxfObj = scene.getObjectByName('dxfObject');
  
  if (pcdObj) {
    scene.remove(pcdObj);
    disposeObject(pcdObj);
  }
  if (dxfObj) {
    scene.remove(dxfObj);
    disposeObject(dxfObj);
  }
  
  // 清理渲染器
  if (renderer) {
    renderer.dispose && renderer.dispose();
    const container = document.getElementById('container');
    if (container && renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }
  
  // 清理GUI
  if (gui) gui.destroy();
  
  // 清理性能统计
  if (stats && stats.dom && stats.dom.parentNode) stats.dom.parentNode.removeChild(stats.dom);
  
  // 强制垃圾回收
  forceGarbageCollection();
});

/**
 * 鼠标移入容器时改变光标样式
 * @param e 鼠标事件
 */
function onContainerMouseOver(e: MouseEvent) {
    const target = e.currentTarget as HTMLElement | null;
  if (target) target.style.cursor = 'grab';
}

function onContainerMouseEnter() {
  ifMove.value = false
}
function vrVisibel(){
  if(vrViewPath.value){
    var iframe = document.getElementById('vrModel') as any;
    if(iframe){
        var currentSrc = iframe?.src;
        iframe.src = '';
        iframe.src = currentSrc;
    }


    vrShow.value = true
  }
  else{
    ElMessage({
      message: '请先上传全景图',
      type: 'error',
    })
    return
  }

}
function pcdObjectVisibel(){
  let dxfObject = scene.getObjectByName('dxfObject');
  let pcdObject = scene.getObjectByName('pcdObject');
  if(!pcdObject){
    ElMessage({
      message: '请先上传pcd文件',
      type: 'error',
    })
    return
  }
  vrShow.value = false
  pcdObject.visible = true
  if (dxfObject) {
    dxfObject.visible = false
  }
  ifMove.value = true
  targetPosition.value.set(1000,0,0)
}
function dxfObjectVisibel(){
  let dxfObject = scene.getObjectByName('dxfObject');
  let pcdObject = scene.getObjectByName('pcdObject');

  if(!dxfObject){
    ElMessage({
      message: '请先上传dxf文件',
      type: 'error',
    })
    return
  }
  vrShow.value = false
  dxfObject.visible = true
  if (pcdObject) {
    pcdObject.visible = false
  }
  ifMove.value = true
  targetPosition.value.set(5,10000,5000)
}

</script>

<template>
    <!-- 主体区域 -->
    <div class="cont-body">
        <div id="canvas" class="canvas" v-if="vrShow">
          <iframe id="vrModel" :src="`http://127.0.0.1/${vrViewPath}/iHouse.html`"
           style="top:0px;left:0px;width:100%;height:100%;position:absolute;cursor:pointer;"></iframe>
        </div>
        <!-- 3D画布区域 -->
        <div class="canvas" v-show="!vrShow">
            <div id="container" style="top:0px;left:0px;width:100%;height:100%;position:absolute;cursor:pointer;"
                @mouseover="onContainerMouseOver" @mousedown="onContainerMouseEnter"></div>
            <div id="myGui"></div>
        </div>

        <el-tooltip content="全景图" placement="top">
            <el-button class="my-fixed-btn" style="right: 15vw;" circle size="large"
            @click="vrVisibel"> 
                <img :src="vrImg" alt="">
            </el-button>
        </el-tooltip>
        <el-tooltip content="平面图" placement="top">
            <el-button class="my-fixed-btn" style="right: 10vw;" circle size="large" 
            @click="dxfObjectVisibel"> 
                <img :src="dxfImg" alt="">
            </el-button>
        </el-tooltip>
        <el-tooltip content="点云图" placement="top">
            <el-button class="my-fixed-btn" style="right: 5vw;" circle size="large"
            @click="pcdObjectVisibel"> 
                <img :src="pcdImg" alt="">
            </el-button>
        </el-tooltip>
    </div>
</template>

<style scoped>
/* 导入样式文件 */
@import '@renderer/assets/config.css';
@import '@renderer/assets/element.css';
@import '@renderer/assets/materialTexture.css';
@import 'element-plus/theme-chalk/dark/css-vars.css';
/* 样式后续迁移 */
.cont-header{
  height: 7%;
}
.cont-body{
  height: 93% !important;
}
.statsDom{
  position: absolute;
  bottom: 0px !important;
}
.label {
  font-size: 14px;
  background-color: #1a1a1a;
  border: 1px solid #000;
  padding: 2px 4px;
  border-radius: 4px;
}
.imgModel{
	width:300px;
  /* height: 80%; */
	transform:translateX(0%)	;
	background-color: #FFF;
  font: 11px 'Lucida Grande', sans-serif !important;
}

.modelFont{
  font: 11px 'Lucida Grande', sans-serif;
}

.failedTexturesClass{
  height: 100%;
  --el-transition-duration: 0s;
}

.dark {
  /* 强行给容器加上暗黑变量背景色啥的 */
  --el-bg-color: #1e1e1e;
  --el-text-color-regular: #ddd;
  --el-table-border-color: #000000;
  --el-table-row-hover-bg-color: #1b1c1c;
  color: #ffffff;
  /* 可继续加你需要覆盖的变量 */
}
:deep(.el-table__empty-block){
  background-color: #000;
}

:deep(.el-collapse-item){
  height: 100%;
}
:deep(.el-collapse-item__wrap){
  height: 100%;
}
:deep(.el-collapse-item__content){
  height: 100%;
  padding-bottom: 0px;
}

:deep(.el-collapse-icon-position-right .el-collapse-item__header){
  padding-right: 0px;
  height: 20px;
  display: flex;
}
:deep(.el-collapse-item__title){
    text-align: center;
}

:deep(.el-collapse-item__header){
  background: #1a1a1a !important;
  color: #fff;
  font-size: 11px !important;
}
:deep(.el-collapse-item__wrap){
  background: #1a1a1a;
  color: #fff;
}
:deep(.el-upload){
  display: flex;
  justify-content: flex-end;
}
:deep(.el-upload--text){
  width: 100%;
}
.el-result{
  width: 10px;
  height: 10px;
}
:deep(.el-tag.el-tag--success){
  background-color: #1f1f1f;
  border-color: #67c23a;
}
:deep(.el-tag.el-tag--warning){
  background-color: #1f1f1f;
  border-color: #c98e37;
}
:deep(.el-upload-dragger){
  margin: auto;
}
.my-fixed-btn {
  position: fixed;
  bottom: 20px; /* 距离底部20px */
  z-index: 999; /* 确保压在3D画布上面 */
  background: rgba(1, 1, 1, 0);
}
.my-fixed-btn img {
  width: 100%;       /* 图片占按钮的比例，调大调小随意 */
  height: 100%;
  object-fit: contain; /* 保持比例缩放，不裁切 */
  pointer-events: none; /* 防止图片挡住按钮点击事件 */
}

:deep(.el-button--large){
  --el-button-size: 4vw;
} 
</style>