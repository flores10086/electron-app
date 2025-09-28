import * as THREE from 'three';
import Stats from 'stats.js';
import { GUI } from 'dat.gui';
import { PCDLoader } from 'three/examples/jsm/loaders/PCDLoader.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader'; 
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry';
import { DxfParser } from 'dxf-parser';
import  yegen  from '../assets/fonts/yegen.json'
const loader = new FontLoader();
const font = loader.parse(yegen);
let instance: ReturnType<typeof createThree> | null = null;

function createThree() {
    let camera: THREE.PerspectiveCamera;  
    let renderer: THREE.WebGLRenderer;    
    let controls: any;                    
    let stats: Stats;                     

    let pcdObject: THREE.Object3D | null = null;
    let dxfObject: THREE.Group | null = null;
    let groundGrid: any;

    const scene = new THREE.Scene();
    let gui = new GUI({ width: 260, autoPlace: false });

    // 初始化相机
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 300000);
    camera.position.set(2500, 2500, 2500);

    // 创建地面
    groundGrid = new THREE.GridHelper(10000, 20, 0xffffff, 0xffffff);
    groundGrid.material.opacity = 0.8;
    groundGrid.material.transparent = true;
    groundGrid.position.y = 0.005; 
    groundGrid.name = 'groundGrid';

    const myGui = document.getElementById('myGui');
    if (myGui) {
        myGui.innerHTML = '';
        myGui.appendChild(gui.domElement);
    }

    // --- 异步文件加载 ---
    async function handleFileChange(file: File): Promise<string> {
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (ext !== 'pcd' && ext !== 'dxf' && ext !== 'dwg') {
            return '仅支持pcd、dxf、dwg格式';
        }

        // 文件大小检查
        const fileSizeMB = file.size / (1024 * 1024);
        const fileSizeGB = fileSizeMB / 1024;
        
        // 仅在Electron环境下限制文件大小
        const isElectron = !!(window.electron);
        if (isElectron && fileSizeGB > 0.3) {
            const error = new Error(`文件过大 (${fileSizeGB.toFixed(2)}GB)`) as any;
            error.isLargeFileError = true;
            error.fileSize = fileSizeGB;
            error.suggestions = [
                '使用浏览器版本处理大文件',
                '分割成小于300MB的文件',
                '压缩或重采样点云数据'
            ];
            throw error;
        }
        
        const data = await file.arrayBuffer();
        
        if (ext === 'pcd') {
            // 清理之前的PCD对象
            if (pcdObject) {
                scene.remove(pcdObject);
                if (pcdObject.geometry) pcdObject.geometry.dispose();
                if (pcdObject.material) {
                    if (Array.isArray(pcdObject.material)) {
                        pcdObject.material.forEach(m => m.dispose());
                    } else {
                        pcdObject.material.dispose();
                    }
                }
                pcdObject = null;
            }

            // 根据环境调整Worker使用阈值
            const workerThreshold = isElectron ? 10 : 100; // Electron: 10MB, 浏览器: 100MB
            if (fileSizeMB > workerThreshold) {
                return new Promise((resolve, reject) => {
                    try {
                        // 使用独立的Worker文件避免CSP问题，兼容打包
                        const worker = new Worker(
                            new URL('./worker.js', import.meta.url), 
                            { 
                                type: 'module',
                                /* @vite-ignore */
                            }
                        );
                        
                        const timeoutId = setTimeout(() => {
                            worker.terminate();
                            reject(new Error('文件处理超时'));
                        }, 60000);
                        
                        worker.postMessage({ data: data, isElectron: isElectron });
                        
                        worker.onmessage = function (e) {
                            clearTimeout(timeoutId);
                            
                            const { geometryData, success, error } = e.data;
                            
                            if (!success || error) {
                                worker.terminate();
                                reject(new Error(error || 'Worker处理失败'));
                                return;
                            }
                            
                            try {
                                
                                const geometry = new THREE.BufferGeometry();
                                
                                geometry.setAttribute('position', new THREE.BufferAttribute(geometryData.positions, 3));
                                
                                if (geometryData.colors) {
                                    geometry.setAttribute('color', new THREE.BufferAttribute(geometryData.colors, 3));
                                }
                                
                                const material = geometryData.colors 
                                    ? new THREE.PointsMaterial({ size: 0.01, vertexColors: true })
                                    : new THREE.PointsMaterial({ size: 0.01, color: 0xffffff });
                                pcdObject = new THREE.Points(geometry, material);
                                pcdObject.rotation.x = -Math.PI / 2;
                                pcdObject.name = 'pcdObject';
                                pcdObject.visible = false;
                                scene.add(pcdObject);

                                const size = new THREE.Vector3();
                                const box = new THREE.Box3().setFromObject(pcdObject);
                                box.getSize(size);

                                const minLength = Math.min(size.x, size.z);
                                let scale = 1;
                                while (minLength * scale < 1000) scale *= 10;
                                pcdObject.scale.set(scale, scale, scale);

                                const box1 = new THREE.Box3().setFromObject(pcdObject);
                                const center = new THREE.Vector3();
                                box1.getCenter(center);
                                pcdObject.position.sub(center);

                                setupDatGui(pcdObject);
                                worker.terminate();
                                
                                if (geometryData.sampled) {
                                    if (geometryData.sampleRatio) {
                                        resolve(`加载成功 (显示 ${(geometryData.sampleRatio * 100).toFixed(1)}% 数据)`);
                                    } else {
                                        resolve(`加载成功 (已采样: ${geometryData.count}/${geometryData.originalCount} 点)`);
                                    }
                                } else {
                                    resolve('加载成功');
                                }
                            } catch (error) {
                                worker.terminate();
                                reject(new Error('3D场景处理失败: ' + (error instanceof Error ? error.message : String(error))));
                            }
                        };
                        
                        worker.onerror = function (error) {
                            clearTimeout(timeoutId);
                            worker.terminate();
                            reject(new Error('Worker处理失败: ' + error.message));
                        };
                    } catch (error) {
                        reject(error);
                    }
                });
            } else {
                // 小文件直接在主线程处理
                try {
                    const loader = new PCDLoader();
                    pcdObject = loader.parse(data);
                    pcdObject.rotation.x = -Math.PI / 2;
                    pcdObject.name = 'pcdObject';
                    pcdObject.visible = false;
                    scene.add(pcdObject);

                    const size = new THREE.Vector3();
                    const box = new THREE.Box3().setFromObject(pcdObject);
                    box.getSize(size);

                    const minLength = Math.min(size.x, size.z);
                    let scale = 1;
                    while (minLength * scale < 1000) scale *= 10;
                    pcdObject.scale.set(scale, scale, scale);

                    const box1 = new THREE.Box3().setFromObject(pcdObject);
                    const center = new THREE.Vector3();
                    box1.getCenter(center);
                    pcdObject.position.sub(center);

                    setupDatGui(pcdObject);
                    return '加载成功';
                } catch (error) {
                    return 'PCD文件解析失败';
                }
            }
        } 
        else if (ext === 'dxf' || ext === 'dwg') {
            if (ext === 'dwg') {
                // DWG 文件转换为 DXF
                const dwgToDxfResponse = await convertDwgToDxf(file) as any;
                if (dwgToDxfResponse.success) {
                    return await handleFileChange(dwgToDxfResponse.dxfFile); // 递归调用，解析转换后的 dxf 文件
                } else {
                    return 'DWG 文件转换失败';
                }
            } 

            // 解析 DXF 文件
            if (dxfObject) {
                scene.remove(dxfObject);
            }

            const parser = new DxfParser();
            const text = new TextDecoder().decode(data);
            const dxf = parser.parseSync(text);
            
            if (dxf && dxf.entities) {
                dxfObject = new THREE.Group();
                dxfObject.name = 'dxfObject';
                dxf.entities.forEach((entity: any) => {
                    if (entity.type === 'LWPOLYLINE') {
                        const points = entity.vertices.map((v: any) => new THREE.Vector3(v.x, 1, v.y));
                        const geometry = new THREE.BufferGeometry().setFromPoints(points);

                        if (entity.closed) {
                            points.push(points[0]);
                            geometry.setFromPoints(points);
                        }

                        const material = new THREE.LineBasicMaterial({ color: 0xffffff });
                        const line = new THREE.Line(geometry, material);
                        dxfObject.add(line);
                    }

                    if (entity.type === 'TEXT') {
                        const textGeo = new TextGeometry(entity.text, {
                            font: font,
                            size: entity.textHeight,
                            height: 0.1,
                        });

                        const textMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
                        const textMesh = new THREE.Mesh(textGeo, textMaterial);

                        textMesh.position.set(entity.startPoint.x, 0, entity.startPoint.y);
                        textMesh.rotation.x = THREE.MathUtils.degToRad(90);
                        textMesh.scale.set(entity.xScale || 1, 1, 1);
                        dxfObject.add(textMesh);
                    }

                    if (entity.type === 'LINE') {
                        const vertices = entity.vertices.map(v => new THREE.Vector3(v.x, 1, v.y));
                        const geometry = new THREE.BufferGeometry().setFromPoints(vertices);

                        const material = new THREE.LineBasicMaterial({ color: 0xffffff });
                        const line = new THREE.Line(geometry, material);

                        dxfObject.add(line);
                    }

                });

                dxfObject.rotation.x = THREE.MathUtils.degToRad(180); 
                
                scene.add(dxfObject);
                groundGrid.visible = false;

                const box = new THREE.Box3().setFromObject(dxfObject);
                const size = new THREE.Vector3();
                box.getSize(size);
                const minLength = Math.min(size.x, size.z);
                let scale = 1;
                while (minLength * scale < 5000) scale *= 10;
                dxfObject.scale.set(scale, 0, scale);

                const box1 = new THREE.Box3().setFromObject(dxfObject);
                const center = new THREE.Vector3();
                box1.getCenter(center);
                dxfObject.position.sub(center);
                return '加载成功';
            } else {
                return 'DXF文件解析失败';
            }
        }

        return '文件处理失败';
    }

    // DWG 转换为 DXF 的函数
    async function convertDwgToDxf(file: File) {
        return new Promise<{ success: boolean, dxfFile?: File }>((resolve) => {
            const reader = new FileReader();
            reader.readAsArrayBuffer(file);
            reader.onload = function (e) {
                const base64Binary = btoa(new Uint8Array(e?.target?.result as ArrayBuffer).reduce(function (data, byte) {
                    return data + String.fromCharCode(byte);
                }, ''));

                const xmlhttp = new XMLHttpRequest();
                xmlhttp.open('POST', 'http://127.0.0.1/service1.asmx', true);

                const sr =
                    '<?xml version="1.0" encoding="utf-8"?>' +
                    '<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">' +
                    '  <soap12:Body>' +
                    '    <DwgToDxf xmlns="http://tempuri.org/">' +
                    '      <byCadData>' + base64Binary + '</byCadData>' +
                    '    </DwgToDxf>' +
                    '  </soap12:Body>' +
                    '</soap12:Envelope>';

                xmlhttp.setRequestHeader('Content-Type', 'text/xml');

                xmlhttp.send(sr);

                xmlhttp.onreadystatechange = function () {
                    if (xmlhttp.readyState == 4) {
                        if (xmlhttp.status == 200) {
                            const jRet = JSON.parse(xmlhttp.responseText);
                            if (jRet.code === '1') {
                                const dxfFileUrl = jRet.dxffile;
                                // 可以直接下载 dxf 文件，或者通过新的请求获取文件内容
                                downloadDxfFile(dxfFileUrl).then(dxfFile => {
                                    resolve({ success: true, dxfFile });
                                }).catch(() => {
                                    resolve({ success: false });
                                });
                            } else {
                                resolve({ success: false });
                            }
                        } else {
                            resolve({ success: false });
                        }
                    }
                };
            };
        });
    }

    // 下载 dxf 文件并返回文件对象
    async function downloadDxfFile(fileUrl: string): Promise<File> {
        return new Promise<File>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', 'http://127.0.0.1/' + fileUrl, true);
            xhr.responseType = 'blob';
            xhr.onload = function () {
                if (xhr.status === 200) {
                    const dxfBlob = xhr.response;
                    const dxfFile = new File([dxfBlob], 'converted.dxf', { type: 'application/dxf' });
                    resolve(dxfFile);
                } else {
                    reject(new Error('文件下载失败'));
                }
            };
            xhr.onerror = function () {
                reject(new Error('文件下载失败'));
            };
            xhr.send();
        });
    }

    function setupDatGui(object: THREE.Object3D) {
        if (gui) gui.destroy();

        gui = new GUI({ width: 260, autoPlace: false });
        const myGui = document.getElementById('myGui');
        if (myGui) {
            myGui.innerHTML = '';
            myGui.appendChild(gui.domElement);
        }
        scene.background = new THREE.Color(0x1a1a1a);

        const params = {
            background: scene.background instanceof THREE.Color ? '#' + scene.background.getHexString() : '#1a1a1a',
            rotateZ: 1,
            groundGrid: true,
        };

        gui.addColor(params, 'background').name('背景色').onChange((val: string) => {
            scene.background = new THREE.Color(val);
        });

        gui.add(params, 'rotateZ', 0, 360).step(0.01).name('旋转').onChange((val: number) => {
            object.rotation.z = val * Math.PI / 180;
        });

        gui.open();
    }

    // 内存清理函数
    function disposeObject(object: THREE.Object3D) {
        if (!object) return;
        
        object.traverse((child) => {
            if (child.geometry) {
                child.geometry.dispose();
            }
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(material => material.dispose());
                } else {
                    child.material.dispose();
                }
            }
            if (child.texture) {
                child.texture.dispose();
            }
        });
    }

    // 强制垃圾回收建议
    function forceGarbageCollection() {
        if (window.gc) {
            window.gc();
        }
    }

    return {
        scene,
        gui,
        camera,
        renderer,
        controls,
        stats,
        pcdObject,
        dxfObject,
        groundGrid,
        handleFileChange,
        disposeObject,
        forceGarbageCollection,
    };
}

// --- 单例返回 ---
export function useThree() {
    if (!instance) instance = createThree();
    return instance;
}