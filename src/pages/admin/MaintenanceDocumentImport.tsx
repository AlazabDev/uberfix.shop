import React, { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Upload, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface ExtractedItem {
  id: string; // معرف مؤقت للواجهة
  title: string;
  client_name: string;
  client_phone: string;
  location: string;
  service_type: string;
  total_cost: number | null;
  completed_at: string;
  description: string;
}

export default function MaintenanceDocumentImport() {
  const [items, setItems] = useState<ExtractedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // تحويل الملف إلى Base64
  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = (error) => reject(error);
    });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setLoading(true);
    try {
      const file = files[0];
      const base64 = await fileToBase64(file);

      const { data, error } = await supabase.functions.invoke("extract-maintenance-documents", {
        body: {
          fileBase64: base64,
          mimeType: file.type,
        },
      });

      if (error) throw error;

      if (data?.items && Array.isArray(data.items)) {
        const mapped = data.items.map((it: any, idx: number) => ({
          id: `item-${Date.now()}-${idx}`,
          title: it.title || "طلب صيانة تاريخي",
          client_name: it.client_name || "",
          client_phone: it.client_phone || "",
          location: it.location || "",
          service_type: it.service_type || "general",
          total_cost: it.total_cost ? Number(it.total_cost) : null,
          completed_at: it.completed_at || new Date().toISOString().split("T")[0],
          description: it.description || "",
        }));
        setItems((prev) => [...prev, ...mapped]);
        toast.success(`تم استخراج ${mapped.length} إذن صيانة بنجاح`);
      }
    } catch (err: any) {
      toast.error(`خطأ أثناء معالجة المستند: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (id: string, field: keyof ExtractedItem, value: any) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  // ترحيل الطلبات الـ 150 دفعة واحدة كتاريخية مكتملة
  const handleBatchImport = async () => {
    if (items.length === 0) return;
    setSaving(true);

    try {
      // تجهيز الكائنات لجدول maintenance_requests
      const recordsToInsert = items.map((it) => ({
        title: it.title,
        description: it.description,
        client_name: it.client_name,
        client_phone: it.client_phone,
        location: it.location,
        service_type: it.service_type,
        estimated_cost: it.total_cost,
        actual_cost: it.total_cost,
        status: "completed", // حالة مكتملة
        workflow_stage: "handover_to_admin", // انتهاء دورة العمل
        channel: "historical_import", // وسم لتمييزها ومنع التنبيهات
        created_at: it.completed_at ? new Date(it.completed_at).toISOString() : new Date().toISOString(),
      }));

      const { error } = await supabase.from("maintenance_requests").insert(recordsToInsert as any);
      if (error) throw error;

      toast.success(`تم ترحيل ${recordsToInsert.length} طلباً تاريخياً بنجاح`);
      setItems([]);
    } catch (err: any) {
      toast.error(`فشل الترحيل: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6" dir="rtl">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold flex items-center justify-between">
            <span>استيراد أذون الصيانة التاريخية بالذكاء الاصطناعي (Gemini)</span>
            <span className="text-sm font-normal text-muted-foreground">
              المسجل في المسودة: {items.length} طلب
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="border-2 border-dashed rounded-lg p-8 text-center space-y-4 cursor-pointer hover:bg-muted/50 transition">
            <Upload className="mx-auto h-12 w-12 text-muted-foreground" />
            <div>
              <label htmlFor="file-upload" className="cursor-pointer font-medium text-primary hover:underline">
                اختر ملفات الصيانة (PDF أو صور أو إكسيل)
              </label>
              <input
                id="file-upload"
                type="file"
                multiple
                accept=".pdf,image/*,.xlsx,.csv"
                className="hidden"
                onChange={handleFileUpload}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground mt-1">يدعم رفع المستندات المجمعة والممسوحة ضوئياً</p>
            </div>
            {loading && (
              <div className="flex items-center justify-center gap-2 text-sm text-primary">
                <Loader2 className="h-4 w-4 animate-spin" />
                جاري استخراج وتحليل البيانات بواسطة الذكاء الاصطناعي...
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="space-y-4">
              <div className="border rounded-md overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>البيان / العنوان</TableHead>
                      <TableHead>العميل</TableHead>
                      <TableHead>الهاتف</TableHead>
                      <TableHead>العنوان / الوحدة</TableHead>
                      <TableHead>السعر (ج.م)</TableHead>
                      <TableHead>التاريخ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Input
                            value={item.title}
                            onChange={(e) => updateItem(item.id, "title", e.target.value)}
                            className="h-8 text-sm"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.client_name}
                            onChange={(e) => updateItem(item.id, "client_name", e.target.value)}
                            className="h-8 text-sm"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.client_phone}
                            onChange={(e) => updateItem(item.id, "client_phone", e.target.value)}
                            className="h-8 text-sm"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.location}
                            onChange={(e) => updateItem(item.id, "location", e.target.value)}
                            className="h-8 text-sm"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={item.total_cost ?? ""}
                            onChange={(e) => updateItem(item.id, "total_cost", e.target.value ? Number(e.target.value) : null)}
                            placeholder="غير محدد"
                            className={`h-8 text-sm ${!item.total_cost ? "border-amber-500 bg-amber-50/20" : ""}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="date"
                            value={item.completed_at}
                            onChange={(e) => updateItem(item.id, "completed_at", e.target.value)}
                            className="h-8 text-sm"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={() => setItems([])} disabled={saving}>
                  تفريغ المسودة
                </Button>
                <Button onClick={handleBatchImport} disabled={saving} className="gap-2">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  ترحيل {items.length} طلب إلى قاعدة البيانات كطلبات تاريخية
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
