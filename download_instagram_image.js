const axios = require('axios');
const fs = require('fs');
const path = require('path');
const SnapInsta = require('./snapinsta_lib');

function extractShortcode(url) {
  const match = url.match(/\/(?:p|reel|tv|share\/p)\/([^/?#]+)/);
  return match ? match[1] : null;
}

async function downloadFile(url, destPath) {
  const response = await axios({
    method: 'get',
    url: url,
    responseType: 'stream'
  });
  return new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(destPath);
    response.data.pipe(writer);
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

async function run() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log("Usage: node download_instagram_image.js <url1> [url2] ...");
    process.exit(1);
  }

  const outputDir = path.join(__dirname, 'Product image');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  for (const url of args) {
    const shortcode = extractShortcode(url);
    if (!shortcode) {
      console.error(`Could not parse shortcode from URL: ${url}`);
      continue;
    }

    console.log(`\nFetching Instagram post details for: ${shortcode}...`);
    try {
      const links = await SnapInsta.getLinks(url);
      if (!links || links.length === 0) {
        console.error(`No downloadable links found for post: ${shortcode}`);
        continue;
      }

      console.log(`Found ${links.length} media item(s). Downloading...`);
      for (const linkObj of links) {
        const suffix = links.length > 1 ? `_${linkObj.idx + 1}` : '';
        const destName = `${shortcode}${suffix}.jpg`;
        const destPath = path.join(outputDir, destName);

        console.log(`Downloading item ${linkObj.idx + 1} to: ${destName}...`);
        await downloadFile(linkObj.url, destPath);
        console.log(`Saved: ${destName}`);
      }
    } catch (err) {
      console.error(`Error downloading post ${shortcode}:`, err.message);
    }
  }
}

run().catch(console.error);
