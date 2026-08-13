const fs = require('fs')
const path = require('path')

const dir = '/home/cagatay/Desktop/projects/KatluxShowcase'

function walkDir(dirPath) {
    fs.readdirSync(dirPath).forEach(file => {
        const fullPath = path.join(dirPath, file)
        
        // Skip node_modules and .git
        if (fullPath.includes('node_modules') || fullPath.includes('.git') || fullPath.includes('dist') || fullPath.includes('.nuxt') || fullPath.includes('.output')) return;

        if (fs.statSync(fullPath).isDirectory()) {
            walkDir(fullPath)
        } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.vue')) {
            let content = fs.readFileSync(fullPath, 'utf8')
            let changed = false
            
            if (content.includes('IUIDatatableAction')) {
                content = content.replace(/IUIDatatableAction/g, 'IKDatatableAction')
                changed = true
            }
            if (content.includes('_UIIcon')) {
                content = content.replace(/_UIIcon/g, '_KIcon')
                changed = true
            }
            
            if (changed) {
                fs.writeFileSync(fullPath, content)
                console.log('Updated', fullPath)
            }
        }
    })
}

walkDir(dir)
