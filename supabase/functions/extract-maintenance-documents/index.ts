import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ExtractionRequest {
  fileBase64?: string;
  mimeType?: string;
  textContent?: string; // في حال رفع ملف Excel أو CSV محول لنص
  instructions?: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { fileBase64, mimeType, textContent } = (await req.json()) as ExtractionRequest;
    const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("LOVABLE_AI_GATEWAY_KEY");

    if (!apiKey) {
      return new Response(JSON.stringify({ error: "Missing AI API Key" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = `أنت مساعد خبير في استخراج وتحليل بيانات أذون الصيانة الفنية والتاريخية.
المهمة: استخراج قائمة طلبات الصيانة من المستند المرفق (PDF، صورة، أو جدول).
يجب إرجاع النتيجة حصراً بصيغة JSON Array بدون أي كود ماركداون خارجي، وكل عنصر يحتوي على الحقول التالية:
- title: عنوان مختصر للعملية (مثال: صيانة تكييف، إصلاح تسريب مياه).
- description: وصف ما تم إنجازه وقطع الغيار إن وجدت.
- client_name: اسم العميل أو المستأجر.
- client_phone: رقم الهاتف بصيغة دولية أو محلية إن وجد.
- location: العنوان أو اسم العقار والوحدة.
- service_type: التصنيف (hvac, plumbing, electrical, carpentry, general).
- total_cost: التكلفة الإجمالية أو السعر إن وجد (رقم فقط).
- completed_at: تاريخ انتهاء الصيانة بصيغة YYYY-MM-DD.
- technician_notes: أي ملاحظات فنية إضافية.
إذا كان الحقل غير واضح أو ناقص، اتركه null لتمكين المراجعة البشرية.`;

    // إعداد الحمولة لنموذج Gemini
    const contents: any[] = [];
    if (fileBase64 && mimeType) {
      contents.push({
        role: "user",
        parts: [
          { text: systemPrompt },
          { inline_data: { mime_type: mimeType, data: fileBase64 } },
        ],
      });
    } else if (textContent) {
      contents.push({
        role: "user",
        parts: [{ text: `${systemPrompt}\n\nنص المستند:\n${textContent}` }],
      });
    } else {
      return new Response(JSON.stringify({ error: "No content provided" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents }),
      }
    );

    const result = await response.json();
    const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const cleanedJson = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
    const extractedData = JSON.parse(cleanedJson);

    return new Response(JSON.stringify({ success: true, items: extractedData }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
