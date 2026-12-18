from __future__ import annotations
import json, os, platform
from datetime import datetime, timezone
import joblib, numpy as np, pandas as pd, sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

ROOT=os.path.dirname(os.path.abspath(__file__))
DATA_PATH=os.path.join(ROOT,"data","arrhythmia.xlsx")
MODEL_DIR=os.path.join(ROOT,"models")
TARGET="arrhythmia"
ID_COLUMNS=["patient_id"]
SEED=42

def make_model():
    return Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("model", RandomForestClassifier(
            n_estimators=500, min_samples_leaf=2, class_weight="balanced",
            random_state=SEED, n_jobs=-1
        ))
    ])

def scores(model, X, y):
    pred=model.predict(X)
    prob=model.predict_proba(X)[:,1]
    return {
        "accuracy":float(accuracy_score(y,pred)),
        "precision":float(precision_score(y,pred,zero_division=0)),
        "recall":float(recall_score(y,pred,zero_division=0)),
        "f1":float(f1_score(y,pred,zero_division=0)),
        "auc":float(roc_auc_score(y,prob)),
        "confusion_matrix":confusion_matrix(y,pred,labels=[0,1]).tolist()
    }

def main():
    if not os.path.isfile(DATA_PATH):
        raise FileNotFoundError(f"Dataset not found: {DATA_PATH}")
    df=pd.read_excel(DATA_PATH)
    if TARGET not in df: raise ValueError(f"Missing target column: {TARGET}")
    X=df.drop(columns=[c for c in ID_COLUMNS+[TARGET] if c in df.columns]).copy()
    y=pd.to_numeric(df[TARGET],errors="raise").astype(int)
    if y.nunique()!=2: raise ValueError("Binary target with two classes is required.")
    non_numeric=X.select_dtypes(exclude=[np.number]).columns.tolist()
    if non_numeric: raise ValueError(f"Non-numeric columns: {non_numeric}")
    # Hold out test data before any feature-selection step.
    X_dev,X_test,y_dev,y_test=train_test_split(X,y,test_size=.20,random_state=SEED,stratify=y)
    X_train,X_val,y_train,y_val=train_test_split(X_dev,y_dev,test_size=.25,random_state=SEED,stratify=y_dev)
    # Rank features using permutation importance on validation data only.
    ranking_model=make_model()
    ranking_model.fit(X_train,y_train)
    perm=permutation_importance(ranking_model,X_val,y_val,n_repeats=20,random_state=SEED,scoring="roc_auc",n_jobs=-1)
    ranking=sorted(
        [{"feature":str(name),"importance_mean":float(mean),"importance_std":float(std)}
         for name,mean,std in zip(X.columns,perm.importances_mean,perm.importances_std)],
        key=lambda d:d["importance_mean"],reverse=True
    )
    selected=[d["feature"] for d in ranking[:10]]
    # Compare 20-feature and selected 10-feature Random Forests on the same untouched test set.
    full_model=make_model()
    full_model.fit(X_dev,y_dev)
    full_metrics=scores(full_model,X_test,y_test)
    final_model=make_model()
    final_model.fit(X_dev[selected],y_dev)
    selected_metrics=scores(final_model,X_test[selected],y_test)
    os.makedirs(MODEL_DIR,exist_ok=True)
    joblib.dump(final_model,os.path.join(MODEL_DIR,"arrhythmia_model.joblib"))
    meta={
      "feature_columns":selected,
      "all_feature_columns":list(X.columns),
      "selected_feature_importance":ranking[:10],
      "feature_importance_all":ranking,
      "median_values":{k:float(X[k].median()) for k in selected},
      "min_values":{k:float(X[k].min()) for k in selected},
      "max_values":{k:float(X[k].max()) for k in selected},
      "selected_model":"Random Forest (10 features)",
      "metrics":selected_metrics,
      "comparison":{
        "Random Forest (20 features)":full_metrics,
        "Random Forest (10 features)":selected_metrics
      },
      "dataset_rows":int(len(df)),
      "positive_count":int((y==1).sum()),
      "negative_count":int((y==0).sum()),
      "missing_values":int(df.isna().sum().sum()),
      "duplicate_rows":int(df.duplicated().sum()),
      "train_validation_test_split":"60/20/20 stratified; random_state=42",
      "feature_selection":"Permutation importance; fitted on training split and ranked on validation split; ROC-AUC scoring; 20 repeats",
      "test_set_used_for_feature_selection":False,
      "threshold":0.5,
      "python_version":platform.python_version(),
      "scikit_learn_version":sklearn.__version__,
      "trained_at_utc":datetime.now(timezone.utc).isoformat()
    }
    with open(os.path.join(MODEL_DIR,"metadata.json"),"w",encoding="utf-8") as f:
        json.dump(meta,f,ensure_ascii=False,indent=2)
    print("Selected 10 features:")
    for item in ranking[:10]: print(f"  {item['feature']}: {item['importance_mean']:.6f} ± {item['importance_std']:.6f}")
    print("\n20-feature test metrics:",json.dumps(full_metrics,indent=2))
    print("\n10-feature test metrics:",json.dumps(selected_metrics,indent=2))
    print("\nSaved model and metadata in models/")

if __name__=="__main__": main()
