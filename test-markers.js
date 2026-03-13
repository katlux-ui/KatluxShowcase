const startMs = new Date('2026-03-01').getTime()
const endMs = new Date('2026-03-31').getTime()
const duration = endMs - startMs
const durationDays = duration / (1000 * 60 * 60 * 24)

let stepUnit = 'month'
const d = new Date(startMs)
d.setHours(0, 0, 0, 0)
if (durationDays <= 45) {
    stepUnit = 'day'
} else if (durationDays <= 180) {
    stepUnit = 'week'
    d.setDate(d.getDate() - d.getDay()) // start of week
} else {
    stepUnit = 'month'
    d.setDate(1)
}

const result = []
while (d.getTime() < endMs) {
    const pct = ((d.getTime() - startMs) / duration) * 100
    if (pct <= 100) {
        let label = ''
        if (stepUnit === 'day') {
            label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
        } else if (stepUnit === 'week') {
            label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
        } else {
            label = d.toLocaleDateString('en', { month: 'short', year: '2-digit' })
        }

        result.push({
            label,
            position: Math.max(0, pct)
        })
    }

    if (stepUnit === 'day') {
        d.setDate(d.getDate() + 1)
    } else if (stepUnit === 'week') {
        d.setDate(d.getDate() + 7)
    } else {
        d.setMonth(d.getMonth() + 1)
    }
}
console.log(result.slice(0, 5), '...', result.length, 'total items')
