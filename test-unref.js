import { ref, reactive, unref } from 'vue'

class Provider {
    constructor() {
        this.pageData = ref([1, 2, 3])
    }
}

const p = new Provider()
const arr = ref([ { provider: p } ])

const proxyP = arr.value[0].provider

console.log("unref on wrapped:", unref(proxyP.pageData))
console.log("unref on original:", unref(p.pageData))
