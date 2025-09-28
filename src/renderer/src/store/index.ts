import { createStore } from 'vuex';

// 定义 State 类型接口，明确 store 中 state 的结构
export interface State {
  vrViewPath: string; // 保存 VR 视图状态信息（比如是否已经显示过 VR 视图）
}

// 创建 Vuex store 实例
export const store = createStore<State>({
  // state 用于存放应用的状态数据
  state() {
    return {
      vrViewPath: '' // 初始化 VR 视图状态为空字符串
    }
  },
  // mutations 用于同步修改 state，必须是同步函数
  mutations: {
    /**
     * 设置 VR 视图状态
     * @param state 当前的 state
     * @param payload 传入的字符串数据
     */
    setMsg(state, payload: string) {
      state.vrViewPath = payload; // 将传入值写入 state
    }
  },
  // actions 用于异步操作或者复杂逻辑，最终通过 commit 调用 mutations
  actions: {
    /**
     * 更新 VR 视图状态
     * @param commit 解构出来的 commit 方法
     * @param payload 要更新的字符串
     */
    updateMsg({ commit }, payload: string) {
      commit('setMsg', payload); // 调用 mutations 修改 state
    }
  },
  // getters 用于获取 state 中的数据，可以做一些计算或加工
  getters: {
    /**
     * 获取 VR 视图状态
     * @param state 当前的 state
     * @returns VR 视图状态字符串
     */
    getMsg(state) {
      return state.vrViewPath; // 返回 state 中的 vrViewPath
    }
  }
});
