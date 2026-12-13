"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ComplianceFlagStatus } from "@searchops/types";

import { loadDashboardSite } from "../../../../src/dashboard-shell";
import {
  convertComplianceFlagToWorkOrder,
  createComplianceReviewFromText,
  updateComplianceFlagStatus
} from "../../../../src/compliance-dashboard";

export async function createComplianceReviewAction(siteId: string, formData: FormData) {
  const searchParams = new URLSearchParams();
  const site = await loadDashboardSite(siteId);

  try {
    const text = String(formData.get("text") ?? "").trim().slice(0, 5000);
    if (text === "") {
      throw new Error("검수할 문구가 비어 있다");
    }
    const result = await createComplianceReviewFromText(site, text);
    searchParams.set("review", result.status);
    searchParams.set("flagCount", String(result.flagCount));
  } catch {
    searchParams.set("review", "failed");
  }

  revalidatePath(`/sites/${siteId}/compliance`);
  redirect(`/sites/${siteId}/compliance?${searchParams.toString()}`);
}

export async function createComplianceWorkOrderAction(
  siteId: string,
  flagId: string,
  _formData: FormData,
) {
  const searchParams = new URLSearchParams();

  try {
    const result = await convertComplianceFlagToWorkOrder(flagId);
    searchParams.set("workOrder", result.status);
    searchParams.set("flagId", result.flagId);
    if (result.workOrderId) {
      searchParams.set("workOrderId", result.workOrderId);
    }
  } catch {
    searchParams.set("workOrder", "failed");
    searchParams.set("flagId", flagId);
  }

  revalidatePath(`/sites/${siteId}/compliance`);
  redirect(`/sites/${siteId}/compliance?${searchParams.toString()}`);
}

export async function updateComplianceFlagStatusAction(
  siteId: string,
  flagId: string,
  status: ComplianceFlagStatus,
  _formData: FormData,
) {
  const searchParams = new URLSearchParams();

  try {
    const result = await updateComplianceFlagStatus(flagId, status);
    searchParams.set("statusUpdate", result.status);
    searchParams.set("flagId", result.flagId);
  } catch {
    searchParams.set("statusUpdate", "failed");
    searchParams.set("flagId", flagId);
  }

  revalidatePath(`/sites/${siteId}/compliance`);
  redirect(`/sites/${siteId}/compliance?${searchParams.toString()}`);
}

