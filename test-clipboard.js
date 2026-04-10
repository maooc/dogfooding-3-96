const { clipboard } = require('electron');

console.log('=== Testing Clipboard File Support ===');
console.log('Platform:', process.platform);

function testRead() {
  console.log('\n--- Available Formats ---');
  const formats = clipboard.availableFormats();
  console.log(formats);

  console.log('\n--- public.file-url ---');
  const fileUrls = clipboard.read('public.file-url');
  console.log('Raw:', fileUrls);

  if (fileUrls) {
    const paths = fileUrls.split('\n').filter(p => p).map(p => {
      let decoded = p.replace('file://', '');
      try { decoded = decodeURIComponent(decoded); } catch(e) {}
      return decoded;
    });
    console.log('Decoded paths:', paths);
  }

  console.log('\n--- FileNameW (Windows) ---');
  if (formats.includes('FileNameW')) {
    const buffer = clipboard.readBuffer('FileNameW');
    console.log('Buffer length:', buffer.length);
    console.log('Buffer:', buffer);
    const str = buffer.toString('ucs2');
    console.log('As UCS2:', str.replace(/\0/g, '\\0'));
  }

  console.log('\n--- Text content ---');
  console.log(clipboard.readText());
}

function testWrite() {
  console.log('\n=== Writing Test Files ===');
  const testPaths = [
    '/Users/' + process.env.USER + '/workspace/test1.txt',
    '/Users/' + process.env.USER + '/workspace/test2.txt'
  ];
  console.log('Writing paths:', testPaths);
  
  if (process.platform === 'darwin') {
    const fileUrls = testPaths.map(p => `file://${p.replace(/ /g, '%20')}`).join('\n');
    clipboard.write({
      text: testPaths.join('\n'),
      'public.file-url': fileUrls
    });
    console.log('Write complete!');
  }
}

if (process.argv.includes('--write')) {
  testWrite();
}

testRead();
