const { execSync } = require('child_process');
const fs = require('fs');

console.log('🔨 Building Bharatpe Attendance Sync System...');

if (!fs.existsSync('dist')) fs.mkdirSync('dist');

console.log('🚀 Creating executable...');
try {
    execSync('npx pkg -t node18-win-x64 server.js -o dist/BharatpayIntegration.exe --compress GZip', { stdio: 'inherit' });
} catch {
    execSync('npx pkg -t node16-win-x64 server.js -o dist/BharatpayIntegration.exe --compress GZip', { stdio: 'inherit' });
}

console.log('📄 Copying configuration files...');

// Copy .env file - CRITICAL for executable to run
if (fs.existsSync('.env')) {
    fs.copyFileSync('.env', 'dist/.env');
    console.log('✓ Copied .env');
} else {
    console.warn('⚠ WARNING: .env file not found! The executable may fail.');
}

if (fs.existsSync('sync_state.json')) {
    fs.copyFileSync('sync_state.json', 'dist/sync_state.json')
    console.log('✓ Copied sync_state.json')
} else {
    console.warn('⚠ WARNING: sync_state.json file not found! The executable may fail.')
}

// Create logs folder if it doesn't exist
if (!fs.existsSync('dist/logs')) {
    fs.mkdirSync('dist/logs', { recursive: true });
    console.log('✓ Created logs folder');
}

//Copy the forntend folder

if (fs.existsSync('frontend')) {
    fs.cpSync('frontend', 'dist/frontend', {
        recursive: true
    });

    console.log('Successfully copied the frontend folder')
}

console.log('✅ Build complete!');
