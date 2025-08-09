use serde::{Deserialize, Serialize};
use tauri::{command, AppHandle, Manager};
use reqwest;
use std::collections::HashMap;

#[derive(Debug, Serialize, Deserialize)]
struct OllamaResponse {
    response: String,
    context: Vec<u32>,
    done: bool,
    metrics: Option<ResponseMetrics>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ResponseMetrics {
    eval_count: u32,
    eval_duration: f64,
    total_duration: f64,
    tokens_per_second: f64,
}

#[derive(Debug, Serialize, Deserialize)]
struct PerformanceMetrics {
    tokens_per_second: f64,
    total_tokens: u64,
    eval_duration: f64,
    gpu_utilization: Option<f64>,
}

#[command]
async fn get_models() -> Result<Vec<String>, String> {
    let client = reqwest::Client::new();
    let response = client.get("http://localhost:11434/api/tags")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    
    let json: serde_json::Value = response.json().await.map_err(|e| e.to_string())?;
    
    let models = json["models"]
        .as_array()
        .ok_or("Invalid response format")?
        .iter()
        .filter_map(|model| model["name"].as_str().map(|s| s.to_string()))
        .collect();
    
    Ok(models)
}

#[command]
async fn generate_response(model: String, prompt: String, context: String) -> Result<String, String> {
    let client = reqwest::Client::new();
    
    // 解析上下文（如果有）
    let context_array: Option<Vec<u32>> = if context.is_empty() {
        None
    } else {
        serde_json::from_str(&context).ok()
    };
    
    let mut body = serde_json::json!({
        "model": model,
        "prompt": prompt,
        "stream": false
    });
    
    if let Some(ctx) = context_array {
        body["context"] = serde_json::Value::Array(
            ctx.into_iter().map(serde_json::Value::from).collect()
        );
    }
    
    let response = client.post("http://localhost:11434/api/generate")
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    
    let ollama_response: OllamaResponse = response.json().await.map_err(|e| e.to_string())?;
    
    // 记录性能指标
    // if let Some(metrics) = ollama_response.metrics {
    //     let _ = AppHandle::emit(
    //         "performance_update", 
    //         PerformanceMetrics {
    //             tokens_per_second: metrics.tokens_per_second,
    //             total_tokens: metrics.eval_count as u64,
    //             eval_duration: metrics.eval_duration,
    //             gpu_utilization: None, // 实际项目中可添加GPU监控
    //         }
    //     );
    // }
    
    Ok(ollama_response.response)
}

#[command]
async fn get_metrics() -> Result<PerformanceMetrics, String> {
    // 实际实现中，这里可以从Ollama的/metrics端点获取数据
    // 或从内部状态收集性能数据
    Ok(PerformanceMetrics {
        tokens_per_second: 0.0,
        total_tokens: 0,
        eval_duration: 0.0,
        gpu_utilization: None,
    })
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_models,
            generate_response,
            get_metrics
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}