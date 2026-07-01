import { ref, reactive } from 'vue'

class Provider {
    constructor() {
        this.filter = ref(null)
    }
}

const p = new Provider()
const arr = ref([ { provider: p } ])

const unwrappedP = arr.value[0].provider

// Assigning to property directly
unwrappedP.filter = "new value"

console.log("Original ref value:", p.filter.value)

// What if it is not wrapped?
const p2 = new Provider()
try {
    p2.filter = "another value" // Will this work?
    console.log("p2 ref value:", p2.filter.value)
} catch(e) {
    console.log("Error:", e.message)
}
