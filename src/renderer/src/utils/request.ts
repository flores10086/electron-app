import axios from 'axios';
import { local_service } from './web_services'

// 创建实例
const service = axios.create({
    baseURL: local_service, 
    timeout: 100000 // 超时时间
});

// 请求拦截器
service.interceptors.request.use(
    config => {
        // contentType: "application/x-www-form-urlencoded",
        // 这里可以加 token 之类的
        // config.headers['contentType'] = "application/x-www-form-urlencoded";
        return config;
    },
    error => {
        return Promise.reject(error);
    }
);

// 响应拦截器
service.interceptors.response.use(
    response => {
        // 如果是 .NET asmx，可能要先解析 JSON
        // try {
        //     return JSON.parse(response.data.d);
        // } catch {
        //     return response.data;
        // }
        return response.data;
    },
    error => {
        console.error('请求出错：', error);
        return Promise.reject(error);
    }
);

export default service;
