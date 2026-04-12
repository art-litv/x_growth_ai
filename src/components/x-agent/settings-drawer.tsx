"use client";

import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface AgentSettings {
  id: string;
  auto_add_to_content_machine: boolean;
  voice_style_id: string | null;
  general_prompt: string | null;
}

interface SettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: AgentSettings;
  onSettingsChange: (settings: AgentSettings) => void;
}

export function SettingsDrawer({
  open,
  onOpenChange,
  settings,
  onSettingsChange,
}: SettingsDrawerProps) {
  const [saving, setSaving] = useState(false);
  const [localSettings, setLocalSettings] = useState<AgentSettings>(settings);

  // Sync when drawer opens
  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      setLocalSettings(settings);
    }
    onOpenChange(isOpen);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/x-agent/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auto_add_to_content_machine: localSettings.auto_add_to_content_machine,
          voice_style_id: localSettings.voice_style_id,
          general_prompt: localSettings.general_prompt,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save settings");
      }

      const { settings: updated } = await res.json();
      onSettingsChange(updated);
      toast.success("Settings saved");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save settings",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Agent Settings</SheetTitle>
          <SheetDescription>
            Configure default behavior for the X Agent.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-4">
          {/* Auto-add to Content Machine */}
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Auto-add to Content Machine</Label>
              <p className="text-xs text-muted-foreground">
                Automatically add generated posts to your content queue.
              </p>
            </div>
            <Switch
              checked={localSettings.auto_add_to_content_machine}
              onCheckedChange={(checked) =>
                setLocalSettings((s) => ({
                  ...s,
                  auto_add_to_content_machine: checked,
                }))
              }
            />
          </div>

          {/* Voice Style */}
          <div className="space-y-2">
            <Label>Voice Style</Label>
            <ToneOfVoicePicker
              value={localSettings.voice_style_id}
              onChange={(styleId) =>
                setLocalSettings((s) => ({ ...s, voice_style_id: styleId }))
              }
              showAuthorStyle={false}
            />
          </div>

          {/* General Prompt */}
          <div className="space-y-2">
            <Label>General Prompt</Label>
            <p className="text-xs text-muted-foreground">
              Default instructions appended to every agent run.
            </p>
            <Textarea
              value={localSettings.general_prompt || ""}
              onChange={(e) =>
                setLocalSettings((s) => ({
                  ...s,
                  general_prompt: e.target.value,
                }))
              }
              placeholder="e.g. Focus on actionable insights. Keep a professional tone."
              rows={4}
            />
          </div>

          {/* Save */}
          <Button onClick={handleSave} disabled={saving} className="w-full">
            {saving && <OrbitLoader className="h-4 w-4 mr-2" />}
            Save Settings
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
