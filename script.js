const groups = {"سیگنال و نوار قلب": ["heart_rate", "pr_interval", "qt_interval", "st_elevation", "p_wave_amplitude", "t_wave_inversion"], "شاخص‌های تغییرپذیری ضربان": ["lf_hf_ratio"], "اطلاعات تکمیلی فرد و آزمایش‌ها": ["hemoglobin", "bmi", "blood_pressure_sys"]};
const labels = {"qt_interval": "فاصله QT (ms)", "t_wave_inversion": "وارونگی موج T", "lf_hf_ratio": "نسبت LF/HF", "p_wave_amplitude": "دامنه موج P", "hemoglobin": "هموگلوبین (مقدار ثبت‌شده در دیتاست)", "st_elevation": "ارتفاع قطعه ST", "heart_rate": "ضربان قلب (bpm)", "bmi": "BMI (مقدار ثبت‌شده در دیتاست)", "pr_interval": "فاصله PR (ms)", "blood_pressure_sys": "فشار سیستولیک (مقدار ثبت‌شده در دیتاست)"};
let meta = null;
const fa = n => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 2 });
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  window.clearTimeout(window.__nabzToastTimer);
  window.__nabzToastTimer = window.setTimeout(() => el.classList.add('hidden'), 3600);
}
async function init() {
  try {
    const response = await fetch('./metadata.json');
    if (!response.ok) throw new Error('metadata.json');
    meta = await response.json();
    document.getElementById('connection').textContent = 'رابط کاربری بارگذاری شد';
    renderFields();
    document.getElementById('featureCount').textContent = `${meta.feature_columns.length} ویژگی منتخب`;
    renderSelectedMetrics(meta.metrics);
  } catch (error) {
    document.getElementById('connection').textContent = 'خطا در بارگذاری اطلاعات';
    document.getElementById('fieldsRoot').innerHTML = '<div class="warning">فایل metadata.json در کنار صفحه پیدا نشد.</div>';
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
  document.getElementById('gaugeProgress').style.strokeDasharray = '0 565.5';
  document.getElementById('gaugeProgress').style.stroke = 'var(--green)';
  document.getElementById('gaugeNumber').textContent = '—٪';
  document.getElementById('gaugeState').textContent = 'پس از تحلیل نمایش داده می‌شود';
  document.getElementById('gaugeDetails').innerHTML = '<div class="gauge-detail">پس از اتصال مدل، نتیجه طبقه‌بندی و آستانه تصمیم اینجا نمایش داده می‌شود.</div>';
  toast('فرم پاک‌سازی شد');
}
document.getElementById('threshold').addEventListener('input', event => {
  document.getElementById('thresholdValue').textContent = `${fa(event.target.value)}٪`;
});
function predict() {
  if (!meta) return toast('اطلاعات پروژه هنوز بارگذاری نشده است');
  const missing = meta.feature_columns.filter(key => {
    const input = document.getElementById(key);
    return !input || input.value.trim() === '' || !Number.isFinite(Number(input.value));
  });
  if (missing.length) return toast('لطفاً هر ۱۰ فیلد را با مقدار عددی تکمیل کنید');
  toast('برای اجرای پیش‌بینی واقعی باید مدل آموزش‌دیده به قالب قابل‌اجرای مرورگر تبدیل و به این پروژه اضافه شود. این نسخه نتیجه ساختگی نمایش نمی‌دهد.');
}
function renderSelectedMetrics(metrics) {
  const percent = value => `${(Number(value) * 100).toFixed(2)}٪`;
  document.getElementById('aucValue').textContent = percent(metrics.auc);
  document.getElementById('f1Value').textContent = percent(metrics.f1);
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
