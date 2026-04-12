"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FileText, X, Upload, File } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface Document {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number;
}

interface DocumentUploadProps {
  categoryId?: string;
  documents: Document[];
  onDocumentsChange: (documents: Document[]) => void;
  disabled?: boolean;
}

const FILE_TYPE_ICONS: Record<string, typeof FileText> = {
  "application/pdf": FileText,
  "text/plain": File,
  "text/markdown": File,
  "text/csv": File,
  "text/html": File,
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentUpload({
  categoryId,
  documents,
  onDocumentsChange,
  disabled = false,
}: DocumentUploadProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    if (!categoryId) {
      toast.error("Please save the topic first before uploading documents");
      return;
    }

    if (documents.length >= 5) {
      toast.error("Maximum 5 documents per topic");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("categoryId", categoryId);

      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Upload failed");
      }

      onDocumentsChange([...documents, data.document]);
      toast.success("Document uploaded");
    } catch (error) {
      console.error("Upload error:", error);
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      const response = await fetch(`/api/documents/${docId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Delete failed");
      }

      onDocumentsChange(documents.filter((d) => d.id !== docId));
      toast.success("Document deleted");
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to delete document");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleUpload(file);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleUpload(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  return (
    <div className="space-y-3">
      {/* Document list */}
      {documents.length > 0 && (
        <div className="space-y-2">
          {documents.map((doc) => {
            const Icon = FILE_TYPE_ICONS[doc.file_type] || FileText;
            return (
              <div
                key={doc.id}
                className="flex items-center gap-2 p-2 rounded-md bg-muted/50 text-sm"
              >
                <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="flex-1 truncate">{doc.file_name}</span>
                <span className="text-xs text-muted-foreground shrink-0">
                  {formatFileSize(doc.file_size)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0"
                  onClick={() => handleDelete(doc.id)}
                  disabled={disabled}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload area */}
      {documents.length < 5 && (
        <div
          className={cn(
            "border-2 border-dashed rounded-lg p-4 text-center transition-colors",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-muted-foreground/50",
            disabled && "opacity-50 cursor-not-allowed",
          )}
          onDrop={disabled ? undefined : handleDrop}
          onDragOver={disabled ? undefined : handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.html"
            onChange={handleFileSelect}
            className="hidden"
            disabled={disabled || isUploading}
          />

          {isUploading ? (
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <OrbitLoader className="h-4 w-4" />
              <span className="text-sm">Uploading...</span>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload className="h-6 w-6 mx-auto text-muted-foreground" />
              <div className="text-sm text-muted-foreground">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-primary hover:underline font-medium"
                  disabled={disabled}
                >
                  Click to upload
                </button>{" "}
                or drag and drop
              </div>
              <p className="text-xs text-muted-foreground">
                PDF, TXT, MD, CSV, HTML (max 10MB)
              </p>
            </div>
          )}
        </div>
      )}

      {!categoryId && documents.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Save the topic first to upload documents
        </p>
      )}
    </div>
  );
}
