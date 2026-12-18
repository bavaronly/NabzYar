from flask import Flask, request, jsonify, send_from_directory
import joblib, json, numpy as np, os, pandas as pd
ROOT=os.path.dirname(os.path.abspath(__file__))
app=Flask(__name__,static_folder=".",static_url_path="")
MODEL_PATH=os.path.join(ROOT,"models","arrhythmia_model.joblib")
META_PATH=os.path.join(ROOT,"models","metadata.json")
MODEL=joblib.load(MODEL_PATH)
with open(META_PATH,encoding="utf-8") as f: META=json.load(f)
FEATURES=META["feature_columns"]

@app.get("/")
def home(): return send_from_directory(ROOT,"index.html")
@app.get("/api/health")
def health(): return jsonify({"status":"ok","model":META["selected_model"],"features":len(FEATURES)})
@app.get("/api/meta")
def meta():
    keys=["feature_columns","all_feature_columns","selected_feature_importance","feature_importance_all",
          "median_values","min_values","max_values","metrics","comparison","selected_model",
          "dataset_rows","positive_count","negative_count","train_validation_test_split"]
    return jsonify({k:META[k] for k in keys if k in META})
@app.post("/api/predict")
def predict():
    body=request.get_json(silent=True) or {}; vals=body.get("values",{})
    try: threshold=float(body.get("threshold",0.5))
    except (TypeError,ValueError): return jsonify({"error":"آستانه نامعتبر است"}),400
    if not 0.05<=threshold<=0.95: return jsonify({"error":"آستانه باید بین ۰٫۰۵ تا ۰٫۹۵ باشد"}),400
    missing=[f for f in FEATURES if f not in vals or vals[f] in (None,"")]
    if missing: return jsonify({"error":"همه ۱۰ فیلد باید تکمیل شوند","missing":missing}),400
    try: row={f:float(vals[f]) for f in FEATURES}
    except (TypeError,ValueError): return jsonify({"error":"مقادیر ورودی باید عددی باشند"}),400
    if not all(np.isfinite(v) for v in row.values()): return jsonify({"error":"مقادیر نامعتبر هستند"}),400
    outside=[f for f,v in row.items() if v<META["min_values"][f] or v>META["max_values"][f]]
    probability=float(MODEL.predict_proba(pd.DataFrame([row],columns=FEATURES))[0,1])
    predicted=int(probability>=threshold)
    return jsonify({"prediction":predicted,"probability":round(probability,6),"threshold":threshold,
      "label":"احتمال بالاترِ برچسب آریتمی در دیتاست" if predicted else "احتمال پایین‌ترِ برچسب آریتمی در دیتاست",
      "outside_training_range":outside,"model":META["selected_model"],
      "disclaimer":"این خروجی صرفاً آموزشی و پژوهشی است و تشخیص پزشکی یا توصیه درمانی محسوب نمی‌شود."})
if __name__=="__main__": app.run(host="127.0.0.1",port=5000,debug=False)
