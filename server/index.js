const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const DATA_DIR = path.join(__dirname, '../data');
const PRESETS_FILE = path.join(DATA_DIR, 'presets.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadPresets() {
  try {
    if (fs.existsSync(PRESETS_FILE)) {
      return JSON.parse(fs.readFileSync(PRESETS_FILE, 'utf-8'));
    }
  } catch (err) {
    console.error('加载预设失败:', err);
  }
  return [];
}

function savePresets(presets) {
  try {
    fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets, null, 2));
    return true;
  } catch (err) {
    console.error('保存预设失败:', err);
    return false;
  }
}

app.get('/api/presets', (req, res) => {
  const presets = loadPresets();
  res.json({ success: true, presets });
});

app.post('/api/presets', (req, res) => {
  const { name, parameters } = req.body;
  
  if (!name || !parameters) {
    return res.status(400).json({ success: false, message: '名称和参数不能为空' });
  }
  
  const presets = loadPresets();
  const newPreset = {
    id: uuidv4(),
    name,
    parameters,
    createdAt: new Date().toISOString()
  };
  
  presets.push(newPreset);
  
  if (savePresets(presets)) {
    res.json({ success: true, preset: newPreset });
  } else {
    res.status(500).json({ success: false, message: '保存失败' });
  }
});

app.delete('/api/presets/:id', (req, res) => {
  const { id } = req.params;
  const presets = loadPresets();
  const index = presets.findIndex(p => p.id === id);
  
  if (index === -1) {
    return res.status(404).json({ success: false, message: '预设不存在' });
  }
  
  presets.splice(index, 1);
  
  if (savePresets(presets)) {
    res.json({ success: true });
  } else {
    res.status(500).json({ success: false, message: '删除失败' });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`水面涟漪模拟器已启动: http://localhost:${PORT}`);
});
