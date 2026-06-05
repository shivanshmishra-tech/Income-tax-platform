import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useUploadKnowledgeDocument, useUpdateTaxRules, getGetTaxRulesQueryKey } from "@workspace/api-client-react";
import { KnowledgeDocumentUploadFileType } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Loader2, UploadCloud, CheckCircle2 } from "lucide-react";

export function KnowledgeCenterModal({ open, onOpenChange }: { open: boolean, onOpenChange: (o: boolean) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  
  const uploadDoc = useUploadKnowledgeDocument();
  const updateRules = useUpdateTaxRules();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const selected = acceptedFiles[0];
      setFile(selected);
      
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(",")[1];
        const ext = selected.name.split(".").pop()?.toLowerCase();
        let fileType: KnowledgeDocumentUploadFileType = KnowledgeDocumentUploadFileType.txt;
        if (ext === "pdf") fileType = KnowledgeDocumentUploadFileType.pdf;
        
        uploadDoc.mutate({
          data: {
            fileName: selected.name,
            fileContent: base64,
            fileType
          }
        }, {
          onError: () => {
            toast({ title: "Upload failed", variant: "destructive" });
            setFile(null);
          }
        });
      };
      reader.readAsDataURL(selected);
    }
  }, [uploadDoc, toast]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'] }, maxFiles: 1 });

  const handleApprove = () => {
    if (!uploadDoc.data?.suggestedUpdates) return;
    
    updateRules.mutate({
      data: uploadDoc.data.suggestedUpdates
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetTaxRulesQueryKey() });
        toast({ title: "Tax rules updated successfully!" });
        onOpenChange(false);
      },
      onError: () => {
        toast({ title: "Update failed", variant: "destructive" });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Knowledge Update Center</DialogTitle>
          <DialogDescription>
            Upload CBDT circulars, Finance Bill amendments, or court judgments
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col gap-4">
          {!uploadDoc.data && !uploadDoc.isPending && (
            <div 
              {...getRootProps()} 
              className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors
                ${isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <input {...getInputProps()} />
              <UploadCloud className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-sm font-medium">Drag & drop a PDF or TXT file here, or click to select</p>
              <p className="text-xs text-muted-foreground mt-2">Only .pdf and .txt files are supported</p>
            </div>
          )}

          {uploadDoc.isPending && (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin mb-4 text-primary" />
              <p>Parsing document and extracting tax rules...</p>
            </div>
          )}

          {uploadDoc.data && (
            <div className="flex flex-col flex-1 overflow-hidden gap-4">
              <div className="bg-muted/50 p-4 rounded-md border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-secondary" />
                  <span className="font-medium">{uploadDoc.data.fileName} parsed successfully</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => { uploadDoc.reset(); setFile(null); }}>
                  Upload Another
                </Button>
              </div>

              <ScrollArea className="flex-1 border rounded-md p-4">
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-sm mb-2 text-primary">Summary</h4>
                    <p className="text-sm leading-relaxed">{uploadDoc.data.parsedSummary}</p>
                  </div>
                  <hr />
                  <div>
                    <h4 className="font-semibold text-sm mb-2 text-primary">Suggested Rule Changes</h4>
                    <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
                      {JSON.stringify(uploadDoc.data.suggestedUpdates, null, 2)}
                    </pre>
                  </div>
                </div>
              </ScrollArea>

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button onClick={handleApprove} disabled={updateRules.isPending}>
                  {updateRules.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Approve & Merge
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
