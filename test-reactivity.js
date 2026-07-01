import { ref, reactive } from 'vue'

class Provider {
    constructor() {
        this.pageData = ref([1, 2, 3])
    }
}

const p = new Provider()
console.log("Before reactive:", p.pageData.value)

const arr = ref([
    {
        config: { provider: p }
    }
])

console.log("After reactive:", arr.value[0].config.provider.pageData.value)
