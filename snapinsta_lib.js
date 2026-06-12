const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const cheerio = require('cheerio');

function _convertBase(d, e, f) {
  const g = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ+/";
  const h = g.slice(0, e);
  const i = g.slice(0, f);

  const j = d.split('').reverse().reduce((acc, b, c) => {
    const index = h.indexOf(b);
    return index !== -1 ? acc + index * Math.pow(e, c) : acc;
  }, 0);

  let k = "";
  let temp = j;

  while (temp) {
    k = i[temp % f] + k;
    temp = Math.floor(temp / f);
  }

  return k || "0";
}

function deobfuscator(h, n, t, e) {
  let r = "";
  let i = 0;
  const lh = h.length;

  while (i < lh) {
    let s = "";

    while (i < lh && h[i] !== n[e]) {
      s += h[i];
      i++;
    }
    s = s.split('').map(c => n.indexOf(c)).join('');
    r += String.fromCharCode(parseInt(_convertBase(s, e, 10)) - t);
    i++;
  }

  return r;
}

const mimeTypes = {
  // Text
  'txt': 'text/plain',
  'html': 'text/html',
  'css': 'text/css',
  'js': 'text/javascript',
  
  // Images
  'jpeg': 'image/jpeg',
  'jpg': 'image/jpeg',
  'png': 'image/png',
  'gif': 'image/gif',
  'svg': 'image/svg+xml',
  'webp': 'image/webp',
  
  // Audio
  'mp3': 'audio/mpeg',
  'wav': 'audio/wav',
  'ogg': 'audio/ogg',
  
  // Video
  'mp4': 'video/mp4',
  'webm': 'video/webm',
  
  // Documents
  'pdf': 'application/pdf',
  'doc': 'application/msword',
  'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'xls': 'application/vnd.ms-excel',
  'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  
  // Archives
  'zip': 'application/zip',
  'rar': 'application/x-rar-compressed',
  '7z': 'application/x-7z-compressed',
  
  // Others
  'json': 'application/json',
  'xml': 'application/xml'
};

function getExtensionMimeType(extension) {
  const ext = extension.toLowerCase().replace(/^\./, '');
  return mimeTypes[ext] || 'application/octet-stream';
}

class SnapInsta {
  static async _getToken() {
    const response = await axios.get('https://snapinst.app/');
    const matches = response.data.match(/name="token" value="(.*?)"/);
    return matches ? matches[1] : null;
  }

  static async _getVariable(instaUrl, token) {
    const response = await axios.post(
      'https://snapinst.app/action2.php',
      new URLSearchParams({
        url: instaUrl,
        token: token
      }),
      {
        headers: {
          'Referer': 'https://snapinst.app/'
        }
      }
    );
    return response.data;
  }

  static _extractVariables(jsCode) {
    const pattern = /\("(\w+)",\d+,"(\w+)",(\d+),(\d+),\d+\)/;
    const matches = jsCode.match(pattern);
    return matches ? matches.slice(1).map(x => /^\d+$/.test(x) ? parseInt(x) : x) : null;
  }

  static _extractSnapinstaLink(htmlSource) {
    let urls = []
    let n = -1
    let onHref = function(href,classification){
      let based = href.split('"')[1].split(`\\`)[0].split("?token=")[1].split("&")[0].split(".")
      for(var idx in based){
        try {
          let array = JSON.parse(Buffer.from(based[idx], 'base64').toString('ascii'))
          if(array.url){
            let mime = getExtensionMimeType(array.filename.split(".")[array.filename.split(".").length - 1])
            n += 1
            urls.push({
              "idx": n,
              "url": array.url,
              "mime": mime
            })
          }
        } catch(err){
          break
        }
      }
    }
    const $ = cheerio.load(htmlSource);
    $('a').each((index, element) => {
      if(element.attribs.href.indexOf("token") !== -1){
        onHref(element.attribs.href,"video")
      }
    });

    $('img').each((index, element) => {
      let img = $(element).attr('src')
      let alt = $(element).attr('alt')
      if(alt.indexOf("av") == -1){
        if(alt.indexOf("view") == -1){
          onHref(img,"image")
        }
      }
    });

    return urls
  }

  static async getLinks(instaUrl) {
    try {
      const token = await this._getToken();
      const jsCode = await this._getVariable(instaUrl, token);
      const jsVariables = this._extractVariables(jsCode);

      if (!jsVariables) {
        throw new Error('Failed to extract variables');
      }

      const htmlSource = deobfuscator(...jsVariables);
      const videoLinks = this._extractSnapinstaLink(htmlSource);

      if (!videoLinks) {
        throw new Error('Download URL(s) not found');
      }

      return videoLinks
    } catch (error) {
      console.error('Error:', error.message);
      throw error;
    }
  }
}

module.exports = SnapInsta;
