"use client";

import { useState } from "react";
import { Users, MailPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageTitle } from "@/components/ui/page-title";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  canDeleteOrganizationMember,
  ORGANIZATION_ROLE_DESCRIPTIONS,
  ORGANIZATION_ROLE_LABELS,
  type OrganizationInviteRole,
  type OrganizationRole,
} from "@/lib/organization/access";
import { FeatureLimitedTooltip } from "@/components/plans/feature-limited-tooltip";

interface OrganizationMember {
  id: string;
  owner_user_id: string;
  member_user_id: string | null;
  invited_email: string;
  role: OrganizationRole;
  status: "pending" | "active";
  joined_at: string | null;
  created_at: string | null;
}

interface OrganizationPageClientProps {
  initialMembers: OrganizationMember[];
  currentRole: OrganizationRole;
  trialLimited: boolean;
  trialEndsAt: string | null;
}

const inviteRoles: OrganizationInviteRole[] = [
  "reply_guy",
  "content_creator",
  "admin",
];

export function OrganizationPageClient({
  initialMembers,
  currentRole,
  trialLimited,
  trialEndsAt,
}: OrganizationPageClientProps) {
  const [members, setMembers] = useState(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<OrganizationInviteRole>("reply_guy");
  const [isInviting, setIsInviting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const trialActionMessage =
    "During the Business trial you can review the Organization workspace, but inviting and managing members unlocks after the trial ends.";
  const formattedTrialEnd = trialEndsAt
    ? new Date(trialEndsAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const inviteMember = async () => {
    if (trialLimited) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      toast.error("Email is required");
      return;
    }

    setIsInviting(true);
    try {
      const response = await fetch("/api/organization/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, role }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to invite member");
      }

      setMembers((current) => [...current, data.member]);
      setEmail("");
      setRole("reply_guy");
      toast.success("Invite sent");
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to invite member",
      );
    } finally {
      setIsInviting(false);
    }
  };

  const removeMember = async (member: OrganizationMember) => {
    if (trialLimited) {
      return;
    }

    setDeletingId(member.id);
    try {
      const response = await fetch("/api/organization/members", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: member.id }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to remove member");
      }

      setMembers((current) => current.filter((item) => item.id !== member.id));
      toast.success("Member removed");
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to remove member",
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <PageTitle
        title="Organization"
        description="Invite extra managers to work inside the same X account workspace."
        infoTooltip="Available on Business. Invited members skip onboarding and work directly inside the owner’s existing dashboard context."
      />

      {trialLimited && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-700 dark:text-sky-300">
          Business trial access is active
          {formattedTrialEnd ? ` until ${formattedTrialEnd}` : ""}. You can
          review this workspace now. Inviting and managing members unlocks
          after the trial.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailPlus className="h-5 w-5" />
            Invite Member
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1.6fr_1fr_auto]">
            <Input
              type="email"
              placeholder="manager@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={trialLimited}
            />
            <Select
              value={role}
              onValueChange={(value) => setRole(value as OrganizationInviteRole)}
              disabled={trialLimited}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {inviteRoles.map((inviteRole) => (
                  <SelectItem key={inviteRole} value={inviteRole}>
                    {ORGANIZATION_ROLE_LABELS[inviteRole]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FeatureLimitedTooltip
              disabled={trialLimited}
              content={trialActionMessage}
              className="w-full md:w-auto"
            >
              <Button onClick={inviteMember} disabled={isInviting || trialLimited}>
                Invite
              </Button>
            </FeatureLimitedTooltip>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {inviteRoles.map((inviteRole) => (
              <div
                key={inviteRole}
                className="rounded-lg border bg-muted/20 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {ORGANIZATION_ROLE_LABELS[inviteRole]}
                  </span>
                  {role === inviteRole && <Badge>Selected</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {ORGANIZATION_ROLE_DESCRIPTIONS[inviteRole]}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Members
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {members.map((member) => {
            const canDelete = canDeleteOrganizationMember({
              actorRole: currentRole,
              targetRole: member.role,
            });

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{member.invited_email}</span>
                    <Badge variant="secondary">
                      {member.role === "owner"
                        ? "Owner"
                        : ORGANIZATION_ROLE_LABELS[
                            member.role as OrganizationInviteRole
                          ]}
                    </Badge>
                    <Badge
                      variant={member.status === "active" ? "default" : "outline"}
                    >
                      {member.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {member.role === "owner"
                      ? "Workspace owner tied to the connected X account."
                      : ORGANIZATION_ROLE_DESCRIPTIONS[
                          member.role as OrganizationInviteRole
                        ]}
                  </p>
                </div>

                {canDelete ? (
                  <FeatureLimitedTooltip
                    disabled={trialLimited}
                    content={trialActionMessage}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => removeMember(member)}
                      disabled={deletingId === member.id || trialLimited}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Remove
                    </Button>
                  </FeatureLimitedTooltip>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Protected
                  </span>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
