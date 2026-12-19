const groups = {
  "سیگنال و نوار قلب": ["qt_interval", "t_wave_inversion", "p_wave_amplitude", "st_elevation", "heart_rate", "pr_interval"],
  "شاخص‌های تغییرپذیری ضربان": ["lf_hf_ratio"],
  "اطلاعات تکمیلی فرد": ["hemoglobin", "bmi", "blood_pressure_sys"]
};
const labels = {
  qt_interval: "فاصله QT (ms)",
  t_wave_inversion: "وارونگی موج T",
  lf_hf_ratio: "نسبت LF/HF",
  p_wave_amplitude: "دامنه موج P",
  hemoglobin: "هموگلوبین (مقیاس دیتاست)",
  st_elevation: "ارتفاع قطعه ST",
  heart_rate: "ضربان قلب (bpm)",
  bmi: "BMI (مقیاس دیتاست)",
  pr_interval: "فاصله PR (ms)",
  blood_pressure_sys: "فشار سیستولیک (مقیاس دیتاست)"
};
let meta = null;
let model = null;
const fa = n => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 2 });

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(window.__nabzToastTimer);
  window.__nabzToastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
}

function init() {
  try {
    meta = window.NABZ_METADATA;
    model = window.NABZ_MODEL;
    if (!meta || !model) throw new Error('فایل‌های داده مدل بارگذاری نشده‌اند');
    if (model.format !== 'nabzyar-rf-json-v1' || !Array.isArray(model.trees) || model.trees.length !== 400) throw new Error('ساختار مدل معتبر نیست');
    document.getElementById('connection').textContent = 'مدل در مرورگر بارگذاری شد';
    renderFields();
    document.getElementById('featureCount').textContent = `${meta.feature_columns.length} ویژگی منتخب`;
    renderMetrics(meta.metrics);
    renderSelectedMetrics(meta.metrics);
  } catch (error) {
    document.getElementById('connection').textContent = 'بارگذاری مدل ناموفق بود';
    document.getElementById('fieldsRoot').innerHTML = '<div class="warning">فایل‌های metadata-data.js و model-data.js باید کنار index.html باشند.</div>';
    console.error(error);
  }
}

function renderFields() {
  const root = document.getElementById('fieldsRoot');
  root.innerHTML = '';
  Object.entries(groups).forEach(([groupName, keys]) => {
    const activeKeys = keys.filter(key => meta.feature_columns.includes(key));
    if (!activeKeys.length) return;
    const section = document.createElement('section');
    section.className = 'group';
    const heading = document.createElement('div');
    heading.className = 'grouptitle';
    heading.textContent = groupName;
    section.appendChild(heading);
    const grid = document.createElement('div');
    grid.className = 'fields';
    activeKeys.forEach(key => {
      const field = document.createElement('div');
      field.className = 'field';
      const label = document.createElement('label');
      label.htmlFor = key;
      label.textContent = labels[key] || key;
      const input = document.createElement('input');
      input.id = key;
      input.name = key;
      input.type = 'number';
      input.step = 'any';
      input.autocomplete = 'off';
      input.placeholder = 'مقدار را وارد کنید';
      field.append(label, input);
      grid.appendChild(field);
    });
    section.appendChild(grid);
    root.appendChild(section);
  });
}

function fillSample() {
  if (!meta) return;
  for (const [key, value] of Object.entries(meta.median_values)) {
    const input = document.getElementById(key);
    if (input) input.value = value;
  }
  toast('مقادیر میانه دیتاست وارد شدند');
}

function resetForm() {
  document.querySelectorAll('#fieldsRoot input').forEach(input => input.value = '');
  document.getElementById('threshold').value = '50';
  document.getElementById('thresholdValue').textContent = '۵۰٪';
  updateGauge(0);
  document.getElementById('gaugeNumber').textContent = '—٪';
  document.getElementById('gaugeState').textContent = 'پس از تحلیل نمایش داده می‌شود';
  document.getElementById('gaugeDetails').innerHTML = '<div class="gauge-detail">پس از تحلیل، نتیجه طبقه‌بندی و آستانه تصمیم اینجا نمایش داده می‌شود.</div>';
  toast('فرم پاک‌سازی شد');
}

document.getElementById('threshold').addEventListener('input', event => {
  document.getElementById('thresholdValue').textContent = `${fa(event.target.value)}٪`;
});

// Browser-side inference: traverse each exported Random Forest decision tree.
function predictProbability(values) {
  let sum = 0;
  for (const tree of model.trees) {
    let nodeIndex = 0;
    let node = tree[nodeIndex];
    while (node[0] >= 0) {
      nodeIndex = values[node[0]] <= node[1] ? node[2] : node[3];
      node = tree[nodeIndex];
    }
    const total = node[4] + node[5];
    sum += total > 0 ? node[5] / total : 0;
  }
  return sum / model.trees.length;
}

function predict() {
  if (!meta || !model) return toast('مدل هنوز بارگذاری نشده است');
  const values = [];
  const outside = [];
  for (const key of meta.feature_columns) {
    const input = document.getElementById(key);
    if (!input || input.value.trim() === '') return toast('لطفاً هر ۱۰ فیلد را تکمیل کنید');
    const value = Number(input.value);
    if (!Number.isFinite(value)) return toast('مقادیر ورودی باید عددی باشند');
    values.push(value);
    if (value < meta.min_values[key] || value > meta.max_values[key]) outside.push(labels[key] || key);
  }
  const probability = predictProbability(values);
  const threshold = Number(document.getElementById('threshold').value) / 100;
  showResult({ probability, prediction: probability >= threshold ? 1 : 0, threshold, outside_training_range: outside });
}

function updateGauge(probability) {
  const pct = Math.max(0, Math.min(1, probability));
  const circumference = 565.5;
  const progress = document.getElementById('gaugeProgress');
  progress.style.strokeDasharray = `${circumference * pct} ${circumference}`;
  progress.style.stroke = pct >= .7 ? 'var(--red)' : pct >= .4 ? 'var(--amber)' : 'var(--green)';
}

function showResult(data) {
  const probability = data.probability;
  const alert = data.prediction === 1;
  updateGauge(probability);
  document.getElementById('gaugeNumber').textContent = `${fa(probability * 100)}٪`;
  document.getElementById('gaugeState').textContent = alert ? 'احتمال بالاتر برای برچسب آریتمی در دیتاست' : 'احتمال پایین‌تر برای برچسب آریتمی در دیتاست';
  document.getElementById('gaugeDetails').innerHTML = `
    <div class="gauge-detail"><strong>نتیجه طبقه‌بندی:</strong> ${alert ? 'کلاس ۱ · برچسب آریتمی' : 'کلاس ۰ · برچسب بدون آریتمی'}</div>
    <div class="gauge-detail"><strong>آستانه تصمیم:</strong> ${fa(data.threshold * 100)}٪</div>
    <div class="gauge-detail"><strong>مدل:</strong> Random Forest · ۴۰۰ درخت تصمیم</div>
    ${data.outside_training_range.length ? `<div class="warning">توجه: ${data.outside_training_range.join('، ')} خارج از بازه داده‌های آموزش است؛ نتیجه را با احتیاط تفسیر کنید.</div>` : ''}
  `;
}

function renderMetrics(metrics) {
  const percent = value => `${(Number(value) * 100).toFixed(2)}٪`;
  document.getElementById('aucValue').textContent = percent(metrics.auc);
  document.getElementById('f1Value').textContent = percent(metrics.f1);
}

function renderSelectedMetrics(metrics) {
  const percent = value => `${(Number(value) * 100).toFixed(2)}٪`;
  document.getElementById('accMetric').textContent = percent(metrics.accuracy);
  document.getElementById('precMetric').textContent = percent(metrics.precision);
  document.getElementById('recMetric').textContent = percent(metrics.recall);
  document.getElementById('f1Metric').textContent = percent(metrics.f1);
  const matrix = metrics.confusion_matrix;
  document.getElementById('tnMetric').textContent = matrix[0][0];
  document.getElementById('fpMetric').textContent = matrix[0][1];
  document.getElementById('fnMetric').textContent = matrix[1][0];
  document.getElementById('tpMetric').textContent = matrix[1][1];
}

init();
