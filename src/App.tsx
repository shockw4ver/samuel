import { invoke } from '@tauri-apps/api/core';
import { useState, useEffect } from 'react';
import ReactJson from 'react-json-view';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';

function App() {
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [conversation, setConversation] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState('');
  const [metrics, setMetrics] = useState<any>({});
  const [perfData, setPerfData] = useState<{time: string, tokens: number}[]>([]);

  // 加载可用模型
  useEffect(() => {
    const fetchModels = async () => {
      const result = await invoke<string[]>('get_models');
      setModels(result);
      if (result.length > 0) setSelectedModel(result[0]);
    };
    fetchModels();
    
    // 启动性能监控
    const interval = setInterval(async () => {
      const metrics: any = await invoke('get_metrics');
      setMetrics(metrics);
      
      // 更新性能图表数据
      setPerfData(prev => [
        ...prev.slice(-29), 
        {
          time: new Date().toLocaleTimeString(),
          tokens: metrics.tokens_per_second || 0
        }
      ]);
    }, 1000);
    
    return () => clearInterval(interval);
  }, []);

  // 发送消息
  const sendMessage = async () => {
    if (!input.trim() || !selectedModel) return;
    
    // 添加用户消息
    const newConversation = [
      ...conversation,
      { role: 'user', content: input }
    ];
    setConversation(newConversation);
    setInput('');
    
    try {
      // 调用模型
      const response = await invoke<string>('generate_response', {
        model: selectedModel,
        prompt: input,
        context: JSON.stringify(newConversation)
      });
      
      // 添加模型回复
      setConversation(prev => [
        ...prev,
        { role: 'assistant', content: response }
      ]);
    } catch (error) {
      console.error('Error generating response:', error);
    }
  };

  return (
    <div className="container">
      <h1>Ollama 模型性能监控</h1>
      
      <div className="layout">
        {/* 左侧面板 */}
        <div className="panel">
          <h2>模型选择</h2>
          <select 
            value={selectedModel} 
            onChange={(e) => setSelectedModel(e.target.value)}
          >
            {models.map(model => (
              <option key={model} value={model}>{model}</option>
            ))}
          </select>
          
          <h2>实时性能</h2>
          <div className="metrics">
            <p>Tokens/s: {metrics.tokens_per_second || 0}</p>
            <p>总tokens: {metrics.total_tokens || 0}</p>
            <p>推理时间: {metrics.eval_duration ? `${metrics.eval_duration.toFixed(2)}ms` : 'N/A'}</p>
            <p>GPU使用: {metrics.gpu_utilization ? `${metrics.gpu_utilization.toFixed(1)}%` : 'N/A'}</p>
          </div>
          
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={perfData}>
              <XAxis dataKey="time"/>
              <YAxis/>
              <Tooltip/>
              <Legend/>
              <Line 
                type="monotone" 
                dataKey="tokens" 
                stroke="#8884d8" 
                name="Tokens/s"
              />
            </LineChart>
          </ResponsiveContainer>
          
          <h2>原始指标</h2>
          <div className="json-view">
            <ReactJson src={metrics} theme="monokai" collapsed={1} />
          </div>
        </div>
        
        {/* 右侧聊天面板 */}
        <div className="chat-panel">
          <div className="conversation">
            {conversation.map((msg, index) => (
              <div key={index} className={`message ${msg.role}`}>
                <strong>{msg.role === 'user' ? '你' : 'AI'}:</strong> 
                {msg.content}
              </div>
            ))}
          </div>
          
          <div className="input-area">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="输入消息..."
            />
            <button onClick={sendMessage}>发送</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;