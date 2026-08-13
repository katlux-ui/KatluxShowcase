import fs from 'fs'

const docPath = '/home/cagatay/Desktop/projects/KatluxShowcase/KATLUX_AI_REFERENCE.md'
let content = fs.readFileSync(docPath, 'utf-8')

const tablesToUpdate = [
    '#### `KTextbox` / `KTextarea`',
    '#### `KSlider` / `KRangeSlider`',
    '#### `KMaskTextbox`',
    '#### `KCombobox`',
    '#### `KCompositeInput`',
    '- **Common Props**:', // For Date/Time pickers
    '#### `KTreePicker`',
    '#### `KHourSelect`'
]

tablesToUpdate.forEach(heading => {
    const headingIndex = content.indexOf(heading)
    if (headingIndex === -1) {
        console.log("Could not find:", heading)
        return
    }
    
    // Find the end of the table header
    const searchArea = content.slice(headingIndex)
    const tableHeaderPattern = /\| --- \| --- \| --- \| --- \|/
    const tableHeaderMatch = tableHeaderPattern.exec(searchArea)
    if (tableHeaderMatch) {
        const insertionIndex = headingIndex + tableHeaderMatch.index + tableHeaderMatch[0].length
        // Insert label prop row immediately after the table header
        content = content.slice(0, insertionIndex) + '\n| `label` | `string` | `\'\'` | Optional label displayed above the component |' + content.slice(insertionIndex)
    } else {
        // Try other table header formats
        const tableHeaderPattern2 = /\| --- \| --- \| --- \| --- \| --- \|/
        const tableHeaderMatch2 = tableHeaderPattern2.exec(searchArea)
        if (tableHeaderMatch2) {
             const insertionIndex = headingIndex + tableHeaderMatch2.index + tableHeaderMatch2[0].length
             content = content.slice(0, insertionIndex) + '\n| `label` | `string` | `\'\'` | - | Optional label displayed above the component |' + content.slice(insertionIndex)
        } else {
             console.log("Could not find table header for:", heading)
        }
    }
})

fs.writeFileSync(docPath, content)
console.log('done')
