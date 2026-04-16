"use client";

import { useState, useEffect } from "react";
import { GoogleGenerativeAI } from "@google/generative-ai";

export default function Home() {
  const [diary, setDiary] = useState("");
  const [sentiment, setSentiment] = useState<number | null>(null);
  const [analysisResult, setAnalysisResult] = useState("");
  const [diaryTitle, setDiaryTitle] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [mounted, setMounted] = useState(false);

  // 일기 목록 관련 상태
  const [isListOpen, setIsListOpen] = useState(false);
  const [diaryList, setDiaryList] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [selectedDateDisplay, setSelectedDateDisplay] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (!mounted) return null; // Prevent hydration mismatch

  const formatDate = (date: Date) => {
    const days = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
    return {
      dateStr: `${date.getMonth() + 1}월 ${date.getDate()}일`,
      dayStr: days[date.getDay()],
      timeStr: date.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", hour12: true })
    };
  };

  const { dateStr, dayStr, timeStr } = formatDate(currentTime);

  const handleAnalyze = async () => {
    if (!diary.trim()) return;
    
    setIsAnalyzing(true);
    setSentiment(null);
    setAnalysisResult("");
    setDiaryTitle("");

    try {
      const genAI = new GoogleGenerativeAI(process.env.NEXT_PUBLIC_GEMINI_API_KEY || "");
      const model = genAI.getGenerativeModel({ 
        model: "gemini-3.1-flash-lite-preview",
        generationConfig: { responseMimeType: "application/json" }
      });

      const prompt = `
        당신은 일기 감성 분석 전문가이자 문학적인 요약가입니다. 주어진 일기 텍스트를 분석하여 다음을 수행하세요.
        
        1. 일기의 내용을 한 문장으로 요약하는 멋진 일기 제목을 지어주세요.
        2. 다음 5가지 감성 중 가장 적절한 하나를 선택하세요: [0: 기쁨, 1: 슬픔, 2: 분노, 3: 놀람, 4: 평온]
        3. 그 이유와 함께 따뜻한 조언이나 공감의 말을 작성해 주세요.
        
        일기 내용: "${diary}"
        
        반드시 다음 JSON 형식으로만 답변하세요:
        {
          "title": "생성된 제목",
          "sentimentIndex": 숫자(0-4),
          "analysis": "분석 및 조언 내용"
        }
      `;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      const data = JSON.parse(response.text());
      
      setDiaryTitle(data.title);
      setSentiment(data.sentimentIndex);
      setAnalysisResult(data.analysis);
    } catch (error) {
      console.error("Analysis failed:", error);
      setAnalysisResult("AI 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRestart = () => {
    if (window.confirm("작성 중인 내용을 모두 지우고 새로 시작하시겠습니까?")) {
      setDiary("");
      setSentiment(null);
      setAnalysisResult("");
      setDiaryTitle("");
      setSelectedDateDisplay(null);
    }
  };

  const fetchDiaryList = async () => {
    setIsLoadingList(true);
    setIsListOpen(true);
    try {
      const response = await fetch(process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || "", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "FETCH" }),
      });
      const result = await response.json();
      if (result.result === "success") {
        setDiaryList(result.data);
      }
    } catch (error) {
      console.error("Fetch list failed:", error);
    } finally {
      setIsLoadingList(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!confirm("이 일기를 정말 삭제하시겠습니까?")) return;

    try {
      const response = await fetch(process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || "", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "DELETE", id }),
      });
      const result = await response.json();
      if (result.result === "success") {
        setDiaryList(diaryList.filter(item => item.id !== id));
      }
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  const selectDiary = (item: any) => {
    setDiary(item.diary);
    setSelectedDateDisplay(item.datetime);
    setSentiment(null);
    setAnalysisResult("");
    setDiaryTitle("");
    setIsListOpen(false);
  };

  const handleSave = async () => {
    if (!diary.trim() || !analysisResult) return;
    
    setIsSaving(true);
    const url = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || "";
    
    if (url.includes("AKfycbz_E_I29U19K0F99K1D1E1E1E1E1E1E")) {
      alert("환경 변수에 구글 앱스 스크립트 웹 앱 URL을 먼저 등록해 주세요! (현재 플레이스홀더 URL입니다)");
      setIsSaving(false);
      return;
    }

    try {
      const response = await fetch(url, {
        method: "POST",
        mode: "cors", // 명시적으로 CORS 설정
        redirect: "follow", // 구글 리다이렉션을 따라가도록 설정
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify({
          action: "SAVE",
          datetime: currentTime.toLocaleString("ko-KR"),
          diary: diary
        }),
      });

      const result = await response.json();
      if (result.result === "success") {
        alert("일기가 구글 시트에 안전하게 저장되었습니다!");
        // 초기 화면으로 리셋
        setDiary("");
        setSentiment(null);
        setAnalysisResult("");
        setSelectedDateDisplay(null);
      } else {
        throw new Error(result.error || "Unknown error occurred");
      }
    } catch (error) {
      console.error("Save failed:", error);
      alert("저장 중 오류가 발생했습니다. Apps Script 설정을 확인해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };

  const emojis = [
    { icon: "😊", label: "기쁨" },
    { icon: "😢", label: "슬픔" },
    { icon: "😡", label: "분노" },
    { icon: "😲", label: "놀람" },
    { icon: "😌", label: "평온" }
  ];

  return (
    <div className="min-h-screen bg-[#f1f4f9] p-6 font-sans text-[#1d1d1f]">
      {/* Header */}
      <header className="mx-auto flex max-w-4xl flex-col gap-1 py-8">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-5xl font-extrabold tracking-tight text-[#2d3a5e] mb-2">
              {selectedDateDisplay ? selectedDateDisplay.split(". ")[1] + "월 " + selectedDateDisplay.split(". ")[2] + "일" : dateStr}
            </h1>
            <p className="text-lg font-medium text-slate-500">
              {selectedDateDisplay ? selectedDateDisplay.split(" ")[selectedDateDisplay.split(" ").length - 2] : dayStr} • {selectedDateDisplay ? selectedDateDisplay.split(" ").slice(-2).join(" ") : timeStr}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <button 
              onClick={fetchDiaryList}
              className="flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-sm font-semibold text-[#5c6ac4] shadow-sm transition-all hover:bg-slate-50 border border-slate-100"
            >
              <span className="text-lg">📖</span> 일기 목록
            </button>
            <h2 className="mt-4 text-2xl font-bold text-[#2d3a5e]">오늘의 일기 회고</h2>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex max-w-4xl flex-col gap-6">
        {/* Diary Entry Area */}
        <div className="relative overflow-hidden rounded-[2.5rem] bg-white p-8 shadow-xl shadow-slate-200/50">
          <textarea
            className="h-64 w-full resize-none bg-transparent text-xl leading-relaxed text-[#4a5568] border-none focus:outline-none placeholder:text-slate-300"
            placeholder="오늘 하루는 어떠셨나요? 당신의 마음을 들려주세요."
            value={diary}
            onChange={(e) => setDiary(e.target.value)}
          />
          <div className="flex justify-end mt-4">
            <button
              onClick={handleAnalyze}
              disabled={isAnalyzing || !diary.trim()}
              className={`flex items-center gap-2 rounded-[1.5rem] px-8 py-4 text-lg font-bold text-white shadow-lg transition-all active:scale-95 ${
                isAnalyzing || !diary.trim()
                  ? "bg-slate-300 cursor-not-allowed"
                  : "bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] hover:shadow-[#8b5cf6]/30"
              }`}
            >
              {isAnalyzing ? (
                <>
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  분석 중...
                </>
              ) : (
                <>
                  <span>✨</span> AI 분석하기
                </>
              )}
            </button>
          </div>
        </div>

        {/* Sentiment Emoji Area */}
        <div className="rounded-[2.5rem] bg-white p-8 shadow-xl shadow-slate-200/50">
          {diaryTitle && (
            <div className="mb-8 text-center animate-in fade-in zoom-in duration-500">
              <span className="inline-block px-4 py-1 mb-2 text-xs font-bold tracking-widest text-[#8b5cf6] uppercase bg-[#8b5cf6]/10 rounded-full">
                AI Generated Title
              </span>
              <h3 className="text-3xl font-black text-[#2d3a5e] tracking-tight">
                "{diaryTitle}"
              </h3>
            </div>
          )}
          
          <div className="flex justify-between px-4">
            {emojis.map((item, index) => (
              <div
                key={index}
                className={`flex h-24 w-24 flex-col items-center justify-center rounded-full transition-all duration-500 bg-slate-50 ${
                  sentiment === index
                    ? "scale-125 bg-white shadow-lg border-2 border-[#8b5cf6]"
                    : "opacity-40 grayscale"
                }`}
              >
                <span className="text-4xl">{item.icon}</span>
                {sentiment === index && (
                  <span className="mt-1 text-xs font-bold text-[#8b5cf6]">{item.label}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* AI Result Area */}
        {analysisResult && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 rounded-[2.5rem] bg-gradient-to-br from-[#f8faff] to-white p-8 shadow-xl shadow-slate-200/50 border border-white">
            <h3 className="mb-4 text-xl font-bold text-[#2d3a5e]">✨ AI 일기 감성 분석 결과</h3>
            <p className="text-lg leading-relaxed text-[#4a5568] whitespace-pre-wrap">
              {analysisResult}
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-center gap-4 mt-8 mb-16">
          <button
            onClick={handleRestart}
            className="flex items-center gap-2 px-8 py-3 rounded-2xl bg-white text-slate-500 font-semibold shadow-sm border border-slate-200 hover:bg-slate-50 transition-all active:scale-95"
          >
            <span>🔄</span> 재시작
          </button>
          <button
            onClick={handleSave}
            disabled={!diary.trim() || !analysisResult || isSaving}
            className={`flex items-center gap-2 px-10 py-3 rounded-2xl font-bold shadow-md transition-all active:scale-95 ${
              !diary.trim() || !analysisResult || isSaving
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-[#2d3a5e] text-white hover:bg-[#1e2746]"
            }`}
          >
            {isSaving ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
                저장 중...
              </>
            ) : (
              <>
                <span>💾</span> 저장하기
              </>
            )}
          </button>
        </div>
      </main>

      {/* Footer / Info */}
      <footer className="mx-auto mt-12 max-w-4xl text-center text-slate-400">
        <p className="text-sm">gemini-3.1-flash-lite-preview 모델을 통해 당신의 마음을 읽어드립니다.</p>
      </footer>
      {/* Diary List Modal */}
      {isListOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="relative w-full max-w-2xl max-h-[80vh] overflow-hidden rounded-[2.5rem] bg-[#f8faff] shadow-2xl flex flex-col">
            <div className="p-6 border-b bg-white flex items-center justify-between">
              <h2 className="text-2xl font-bold text-[#2d3a5e]">과거 일기 기록</h2>
              <button 
                onClick={() => setIsListOpen(false)}
                className="p-2 rounded-full hover:bg-slate-100 transition-colors"
              >
                ✕
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {isLoadingList ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#8b5cf6] border-t-transparent" />
                  <p className="font-medium text-slate-500">기록을 불러오고 있어요...</p>
                </div>
              ) : diaryList.length === 0 ? (
                <div className="text-center py-20 text-slate-400">
                   <p className="text-5xl mb-4">📭</p>
                   <p>아직 저장된 일기가 없습니다.</p>
                </div>
              ) : (
                diaryList.map((item) => (
                  <div 
                    key={item.id}
                    onClick={() => selectDiary(item)}
                    className="group relative bg-white p-5 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md hover:border-[#8b5cf6]/30 transition-all cursor-pointer"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-bold text-[#8b5cf6] bg-[#8b5cf6]/10 px-3 py-1 rounded-full">
                        {item.datetime}
                      </span>
                      <button 
                        onClick={(e) => handleDelete(e, item.id)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-red-500 transition-all"
                      >
                        🗑️
                      </button>
                    </div>
                    <p className="text-slate-600 line-clamp-2 leading-relaxed">
                      {item.diary}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
