import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, query, doc, setDoc } from 'firebase/firestore';
import { User, Home, CreditCard, PenTool, CheckCircle, Printer, Send, FileText, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';

// Firebase Configuration
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'arnona-objection-hapardes';

const App = () => {
  const [user, setUser] = useState(null);
  const [signatures, setSignatures] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showFullLetter, setShowFullLetter] = useState(true);
  
  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    houseNumber: '',
    idNumber: ''
  });

  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const FULL_LETTER_CONTENT = {
    title: "השגה קבוצתית והתנגדות לעדכון חיובי ארנונה בגין מצללות וחללי גג – רחוב הפרדס",
    body: [
      "אנו, החתומים מטה, תושבי העיר ובעלי נכסים ברחוב הפרדס, המאופיין בבנייה של צמודי קרקע דו-משפחתיים, פונים אליכם בהמשך למכתבי העדכון ו/או דרישות המדידה שנשלחו לאחרונה לדיירי השכונה.",
      "ברצוננו להביע את התנגדותנו הרשמית לתוספת החיובים המתוכננת, וזאת בהסתמך על הטיעונים הבאים:",
      "1. בעניין המצללות (פרגולות): רובם המכריע של המתקנים המדוברים עונים להגדרת 'מצללה' כמשמעותה בתיקון 101 לחוק התכנון והבנייה. הקירוי המותקן עליהם (קירוי שקוף/סנטף) הינו קירוי קל להגנה מפני גשם בלבד, ואינו מהווה עילה להפיכת המצללה לשטח עיקרי או לשטח שירות החייב בארנונה מלאה.",
      "2. בעניין חללי הגג (גגות רעפים): ברצוננו להדגיש כי בחללי הגג המדוברים בנכסינו אין כל גרם מדרגות או גישה קבועה מתוך הבית. מדובר בחלל טכני שנוצר תחת גג הרעפים כחלק משלד המבנה בלבד, ללא רצפה יצוקה, ללא טיח וללא תשתיות. השטח אינו ראוי לכל שימוש ואינו עונה להגדרה של 'בנין'.",
      "3. מבחן הגובה: בשל שיפועי גג הרעפים המבניים, חלקים נרחבים מהחלל אינם מגיעים לגובה המינימלי של 1.70 מטרים הנדרש על פי צו הארנונה של עיריית מגדל העמק לצורך חיוב.",
      "לסיכום: אנו דורשים כי העירייה תבטל את הכוונה לעדכון החיובים בגין חללים אלו ומזמינים את נציגיכם לבדיקה פיזית בנכסים."
    ]
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) { console.error("Auth error", err); }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const q = collection(db, 'artifacts', appId, 'public', 'data', 'signatures');
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Sort signatures by house number for better organization in the PDF
      const sorted = docs.sort((a, b) => parseInt(a.houseNumber) - parseInt(b.houseNumber));
      setSignatures(sorted);
    }, (err) => console.error("Firestore error", err));
    return () => unsubscribe();
  }, [user]);

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0].clientX);
    const clientY = e.clientY || (e.touches && e.touches[0].clientY);
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0].clientX);
    const clientY = e.clientY || (e.touches && e.touches[0].clientY);
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    ctx.lineTo(x, y);
    ctx.stroke();
    // Prevent scrolling when drawing on touch devices
    if (e.touches) e.preventDefault();
  };

  const stopDrawing = () => setIsDrawing(false);
  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.fullName || !formData.houseNumber || !formData.idNumber) return;
    
    // Validate if something was drawn on canvas
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pixelData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const isCanvasEmpty = !Array.from(pixelData).some(p => p !== 0);
    if (isCanvasEmpty) {
        alert("נא לחתום בתוך המסגרת לפני השליחה");
        return;
    }

    setIsSubmitting(true);
    const signatureImage = canvas.toDataURL();
    try {
      const signaturesRef = collection(db, 'artifacts', appId, 'public', 'data', 'signatures');
      await addDoc(signaturesRef, {
        ...formData,
        signature: signatureImage,
        timestamp: new Date().toISOString(),
        userId: user.uid
      });
      setHasSigned(true);
    } catch (err) { console.error("Submit error", err); }
    finally { setIsSubmitting(false); }
  };

  const handlePrint = () => {
    // Critical fix for iframe printing: ensure focus and use a small timeout
    window.focus();
    setTimeout(() => {
        window.print();
    }, 250);
  };

  if (!user) return <div className="flex items-center justify-center h-screen bg-gray-50 font-sans">טוען מערכת...</div>;

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 font-sans text-right" dir="rtl">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Header - Hidden on Print */}
        <header className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 text-center no-print">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800 mb-2 tracking-tight">עצומת תושבי רחוב הפרדס</h1>
          <p className="text-slate-500">התנגדות קבוצתית לעדכון חיובי ארנונה</p>
          <div className="mt-4 flex justify-center gap-4">
             <button 
                onClick={() => setShowAdmin(!showAdmin)}
                className="text-sm font-semibold text-blue-600 bg-blue-50 px-5 py-2.5 rounded-full hover:bg-blue-100 transition-all flex items-center gap-2"
             >
               {showAdmin ? 'חזרה למסך חתימה' : <><Printer size={16}/> צפייה וייצוא PDF (ניהול)</>}
             </button>
          </div>
        </header>

        {showAdmin ? (
          /* Admin View - Optimized for PDF Export */
          <div className="space-y-8 animate-in fade-in duration-500">
            {/* Action Bar */}
            <div className="bg-white p-4 rounded-xl shadow-sm border flex justify-between items-center no-print">
               <div>
                  <h2 className="font-bold text-slate-700">תצוגת ניהול וייצוא</h2>
                  <p className="text-xs text-slate-400">כאן תוכל להפיק את המסמך הסופי להגשה</p>
               </div>
               <button 
                onClick={handlePrint}
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-xl hover:bg-blue-700 transition shadow-lg shadow-blue-100 font-bold"
              >
                <Printer size={18} />
                הדפס / שמור כ-PDF
              </button>
            </div>

            {/* Document Content for Export */}
            <div className="bg-white p-12 rounded-lg shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:m-0">
              <div className="mb-10">
                <h2 className="text-2xl font-bold underline mb-8 text-center" style={{ textUnderlineOffset: '8px' }}>{FULL_LETTER_CONTENT.title}</h2>
                <div className="text-right space-y-5 text-[1.1rem] leading-relaxed text-black">
                  {FULL_LETTER_CONTENT.body.map((paragraph, i) => (
                    <p key={i} className="text-justify">{paragraph}</p>
                  ))}
                </div>
              </div>

              <div className="mt-16">
                <h3 className="text-xl font-bold border-b-2 border-black pb-2 mb-6">רשימת הדיירים החתומים (רחוב הפרדס)</h3>
                <table className="w-full border-collapse border border-black text-sm">
                  <thead>
                    <tr className="bg-slate-50 print:bg-transparent">
                      <th className="p-3 border border-black text-right w-1/3">שם מלא</th>
                      <th className="p-3 border border-black text-center w-20">מס' בית</th>
                      <th className="p-3 border border-black text-right w-32">ת.ז.</th>
                      <th className="p-3 border border-black text-center">חתימה</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signatures.map((sig) => (
                      <tr key={sig.id} className="break-inside-avoid">
                        <td className="p-3 border border-black font-medium">{sig.fullName}</td>
                        <td className="p-3 border border-black text-center">{sig.houseNumber}</td>
                        <td className="p-3 border border-black">{sig.idNumber}</td>
                        <td className="p-3 border border-black text-center bg-white">
                          <img src={sig.signature} alt="חתימה" className="h-10 object-contain mx-auto mix-blend-multiply" />
                        </td>
                      </tr>
                    ))}
                    {signatures.length === 0 && (
                      <tr>
                        <td colSpan="4" className="p-8 text-center text-slate-400 italic">טרם נאספו חתימות במערכת</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              
              <div className="mt-12 text-sm text-slate-500 text-left print:text-black italic">
                הופק באמצעות מערכת "רחוב הפרדס" בתאריך: {new Date().toLocaleDateString('he-IL')}
              </div>
            </div>
          </div>
        ) : hasSigned ? (
          /* Success Screen */
          <div className="bg-white p-12 rounded-2xl shadow-sm border border-green-100 text-center animate-in zoom-in duration-300">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-green-100 text-green-600 rounded-full mb-6">
              <CheckCircle size={40} />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">תודה על הצטרפותך!</h2>
            <p className="text-slate-500 mb-8 font-medium">חתימתך נקלטה בהצלחה ותצורף למסמך הרשמי שיוגש לעיריית מגדל העמק.</p>
            <button 
              onClick={() => { setHasSigned(false); clearCanvas(); setFormData({fullName:'', houseNumber:'', idNumber:''}); }}
              className="bg-blue-50 text-blue-600 px-8 py-3 rounded-xl font-bold hover:bg-blue-100 transition"
            >
              לחתימה נוספת (בן/בת זוג)
            </button>
          </div>
        ) : (
          /* Main Form View */
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            
            {/* The Full Letter Display */}
            <section className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 relative">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold flex items-center gap-2 text-slate-800">
                  <FileText size={24} className="text-blue-600" />
                  נוסח המכתב המלא
                </h2>
                <button 
                  onClick={() => setShowFullLetter(!showFullLetter)}
                  className="bg-slate-50 p-2 rounded-lg text-slate-400 hover:text-slate-600 transition"
                >
                  {showFullLetter ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </button>
              </div>
              
              {showFullLetter && (
                <div className="space-y-4 text-slate-700 leading-relaxed border-t pt-6 text-lg animate-in fade-in slide-in-from-top-2">
                  <p className="font-bold underline text-center text-xl mb-4">{FULL_LETTER_CONTENT.title}</p>
                  {FULL_LETTER_CONTENT.body.map((p, i) => (
                    <p key={i} className="text-justify">{p}</p>
                  ))}
                </div>
              )}
              {!showFullLetter && (
                <p className="text-slate-400 italic cursor-pointer" onClick={() => setShowFullLetter(true)}>המכתב מקופל. לחץ כאן לקריאת הנוסח המלא לפני החתימה.</p>
              )}
            </section>

            {/* Signature Form */}
            <form onSubmit={handleSubmit} className="bg-white p-8 rounded-2xl shadow-sm border-2 border-blue-100 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                    <User size={16} className="text-blue-500" /> שם מלא
                  </label>
                  <input 
                    required
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                    placeholder="ישראל ישראלי"
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                    <Home size={16} className="text-blue-500" /> מספר בית
                  </label>
                  <input 
                    required
                    type="text"
                    value={formData.houseNumber}
                    onChange={(e) => setFormData({...formData, houseNumber: e.target.value})}
                    placeholder="למשל: 14"
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                    <CreditCard size={16} className="text-blue-500" /> תעודת זהות
                  </label>
                  <input 
                    required
                    type="text"
                    maxLength={9}
                    value={formData.idNumber}
                    onChange={(e) => setFormData({...formData, idNumber: e.target.value})}
                    placeholder="9 ספרות"
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>
              </div>

              {/* Signature Canvas */}
              <div className="space-y-3">
                <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                  <PenTool size={16} className="text-blue-500" /> חתימה (חתמו בתוך המסגרת עם האצבע או העכבר)
                </label>
                <div className="relative group">
                  <canvas
                    ref={canvasRef}
                    width={800}
                    height={250}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    className="w-full h-48 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl cursor-crosshair group-hover:border-blue-300 transition-colors"
                  />
                  <button 
                    type="button"
                    onClick={clearCanvas}
                    className="absolute top-4 left-4 text-xs font-bold text-red-500 bg-white px-3 py-1.5 rounded-full shadow-md hover:bg-red-50 border border-red-100 transition-all flex items-center gap-1"
                  >
                    <Trash2 size={12} />
                    נקה חתימה
                  </button>
                </div>
              </div>

              <button 
                disabled={isSubmitting}
                type="submit"
                className="w-full bg-blue-600 text-white p-5 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 hover:bg-blue-700 transition shadow-lg shadow-blue-200 active:scale-[0.98] disabled:opacity-50"
              >
                {isSubmitting ? 'מעבד חתימה...' : (
                  <>
                    <Send size={22} />
                    אישור וחתימה על המכתב
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        <footer className="text-center text-slate-400 text-xs py-10 no-print border-t border-slate-100 mt-10">
          מערכת חתימות מאובטחת לתושבי רחוב הפרדס, מגדל העמק &copy; 2026
        </footer>
      </div>
      
      {/* Enhanced Print Styles for a perfect PDF */}
      <style>{`
        @media print {
          @page {
            margin: 1.5cm;
            size: A4;
          }
          body { 
            background: white !important; 
            color: black !important;
            font-size: 12pt;
            padding: 0 !important;
          }
          .no-print { display: none !important; }
          .print-break { page-break-before: always; }
          canvas { display: none; }
          .max-w-4xl { max-width: 100% !important; width: 100% !important; margin: 0 !important; }
          table { width: 100% !important; border-collapse: collapse !important; border: 1.5px solid black !important; }
          th, td { border: 1px solid black !important; padding: 10px !important; color: black !important; }
          th { background-color: #f0f0f0 !important; -webkit-print-color-adjust: exact; }
          h2, h3 { color: black !important; text-align: center !important; }
          .mix-blend-multiply { mix-blend-mode: multiply !important; }
        }
      `}</style>
    </div>
  );
};

export default App;
