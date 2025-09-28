import httpRequest from "../request.js"

// 上传全景图
export const UploadPanorama = (params: { UserAccount: string; PanoramaImage: string }) => {
    return httpRequest({
        method: 'POST',
        url: 'PanoramaService.asmx/UploadPanorama',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        data: new URLSearchParams({
            PanoramaParameter: JSON.stringify(params)
        }).toString()
    });
};

//获取视频的某一帧
export const GetPanoramImage = (params: { file: string; second: string }) => {
    return httpRequest({
        method: 'POST',
        url: 'PanoramaService.asmx/GetPanoramImage',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        data: new URLSearchParams({
            jsonData: JSON.stringify(params)
        }).toString()
    });
};

//生成可编辑类型全景
// 跳转到全景编辑页面
export const BuilderEditPage = (url:string) => {
    return httpRequest({
        method: 'POST',
        url: 'PanoramaService.asmx/EditPanorama',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        data: {
            Parameters: '{"PanoramaAddr":"' + url + '"}'
        },
    });
};

export const loadXMLDoc = async (dname: string): Promise<Document> => {
  const res = await httpRequest({
    method: 'GET',
    url: dname + '?' + Math.ceil(Math.random() * 100),
    responseType: 'text',   // 确保返回的是纯文本
  });

  return new DOMParser().parseFromString(res as unknown as string, 'text/xml');
};

export const loadHttpFile = async (dname: string): Promise<Document> => {
  return httpRequest({
    method: 'GET',
    url: dname + '?' + Math.ceil(Math.random() * 100),
    responseType: 'text',   // 确保返回的是纯文本
  });
};

export const UpdateVR = (urlSplit, logoData) => {
    return httpRequest({
        method:'POST',
        url:'PanoramaService.asmx/UploadFile',
        headers:{
            'Content-Type': "application/x-www-form-urlencoded",
        },
        data: {
			Parameters: "{FilePathName:'" + urlSplit + "',FileData:'" + logoData + "'}",
		},
    })
}
