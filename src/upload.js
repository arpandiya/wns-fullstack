const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { HttpError, bad } = require('./utils');

const MAX_IMAGE = 5 * 1024 * 1024;

/**
 * Accepts JSON or multipart/form-data with one optional image field.
 * Uses Node's built-in multipart parser. Mount AFTER authentication.
 */
function imageForm(field) {
  return [
    express.raw({ type: 'multipart/form-data', limit: MAX_IMAGE + 100 * 1024 }),
    async (req, res, next) => {
      if (!req.is('multipart/form-data')) {
        req.body ||= {};
        return next();
      }
      let form;
      try {
        form = await new Response(req.body, { headers: { 'content-type': req.headers['content-type'] } }).formData();
      } catch {
        throw bad('Malformed form data');
      }
      const body = {};
      for (const [key, value] of form) {
        if (typeof value === 'string') {
          body[key] = value;
        } else if (key === field && value.size > 0) {
          if (value.size > MAX_IMAGE) throw new HttpError(413, 'Image must be 5 MB or smaller');
          req.image = Buffer.from(await value.arrayBuffer());
        } else if (value.size > 0) {
          throw bad(`Unexpected file field "${key}", use "${field}"`);
        }
      }
      req.body = body;
      next();
    },
  ];
}

// Trust the file's first bytes, not the client's filename or content type
function extensionOf(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function fileStore(dataDir) {
  const dir = path.resolve(dataDir, 'uploads');
  return {
    dir,
    save(buffer) {
      const ext = extensionOf(buffer);
      if (!ext) throw bad('Only JPG, PNG or WEBP images are allowed');
      const name = `${crypto.randomUUID()}.${ext}`;
      fs.writeFileSync(path.join(dir, name), buffer);
      return name;
    },
    remove(name) {
      if (name) fs.rmSync(path.join(dir, path.basename(name)), { force: true });
    },
  };
}

const fileUrl = (name) => (name ? `/api/files/${name}` : null);

module.exports = { imageForm, fileStore, fileUrl };
