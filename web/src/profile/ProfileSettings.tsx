import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";

import type { VerifiedAccount } from "../auth/account-api";
import { ProfileAvatar } from "./ProfileAvatar";
import type { Profile } from "./profile-api";
import {
  profileErrorMessage,
  saveDisplayName,
  saveProfileAvatar,
} from "./profile-api";
import { useProfile } from "./use-profile";
import "./profile.css";

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxAvatarBytes = 5 * 1024 * 1024;

export function ProfileSettings({ account }: { account: VerifiedAccount }) {
  const { query, queryKey, accessToken } = useProfile();
  const queryClient = useQueryClient();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [selection, setSelection] = useState<{
    file: File;
    url: string;
  } | null>(null);

  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.url);
    },
    [selection],
  );

  async function updateProfile(changes: Partial<Profile>) {
    await queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData<Profile>(queryKey, (current) =>
      current ? { ...current, ...changes } : undefined,
    );
    await queryClient.invalidateQueries({ queryKey, exact: true });
  }

  const nameMutation = useMutation({
    mutationFn: (name: string | null) => saveDisplayName(accessToken, name),
    onSuccess: async (changes) => {
      setNameDraft(null);
      await updateProfile(changes);
    },
  });
  const photoMutation = useMutation({
    mutationFn: (file: File | null) => saveProfileAvatar(accessToken, file),
    onSuccess: async (changes) => {
      setSelection(null);
      await updateProfile(changes);
    },
  });

  const saved = query.data;
  const name = nameDraft ?? saved?.displayName ?? "";
  const busy = nameMutation.isPending || photoMutation.isPending;

  function submitName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saved || busy) return;
    const trimmed = name.trim();
    nameMutation.reset();
    setNameError("");
    if ([...trimmed].length > 50) {
      setNameError("Use 50 characters or fewer.");
      return;
    }
    if ((trimmed || null) !== saved.displayName) {
      nameMutation.mutate(trimmed || null);
    }
  }

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    photoMutation.reset();
    setPhotoError("");
    setSelection(null);

    if (!allowedTypes.includes(file.type)) {
      setPhotoError("Choose a JPEG, PNG, or WebP image.");
    } else if (file.size > maxAvatarBytes) {
      setPhotoError("Choose an image that is 5 MiB or smaller.");
    } else {
      setSelection({ file, url: URL.createObjectURL(file) });
    }
  }

  function cancelPreview() {
    setSelection(null);
    setPhotoError("");
    photoMutation.reset();
  }

  return (
    <section
      className="content-panel settings-profile"
      aria-labelledby="profile-heading"
    >
      <div className="panel-heading">
        <span className="section-icon" aria-hidden="true">
          <UserRound size={21} />
        </span>
        <h2 id="profile-heading" tabIndex={-1}>
          Profile
        </h2>
      </div>

      {!saved && query.isPending && (
        <p className="profile-loading" role="status">
          Loading your profile...
        </p>
      )}
      {query.isError && (
        <div className="profile-load-error">
          <p className="auth-feedback auth-error" role="alert">
            Cubby couldn't load your profile.
          </p>
          <button
            className="auth-secondary"
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            {query.isFetching ? "Loading..." : "Retry profile"}
          </button>
        </div>
      )}
      {saved && (
        <div className="profile-editor">
          <form
            className="profile-name-form auth-form"
            onSubmit={submitName}
            aria-busy={nameMutation.isPending}
          >
            <label className="auth-field">
              <span>Display name</span>
              <input
                autoComplete="nickname"
                value={name}
                onChange={(event) => {
                  setNameDraft(event.currentTarget.value);
                  setNameError("");
                  nameMutation.reset();
                }}
                disabled={busy}
                aria-describedby="profile-name-help"
              />
            </label>
            <p id="profile-name-help" className="profile-help">
              Up to 50 characters. Leave it blank to clear your name.
            </p>
            {(nameError || nameMutation.isError) && (
              <p className="auth-feedback auth-error" role="alert">
                {nameError ||
                  profileErrorMessage(
                    nameMutation.error,
                    "Name could not be saved. Try again.",
                  )}
              </p>
            )}
            {nameMutation.isSuccess && (
              <p className="auth-feedback auth-success" role="status">
                Name saved.
              </p>
            )}
            <button
              className="auth-primary"
              type="submit"
              disabled={busy || (name.trim() || null) === saved.displayName}
            >
              {nameMutation.isPending ? "Saving name..." : "Save name"}
            </button>
          </form>

          <div className="profile-photo" aria-busy={photoMutation.isPending}>
            <h3>Profile picture</h3>
            <div className="profile-photo-row">
              <div
                className="profile-photo-preview"
                role="img"
                aria-label={
                  selection ? "Photo preview" : "Current profile picture"
                }
              >
                <ProfileAvatar
                  displayName={saved.displayName}
                  email={account.email}
                  url={selection?.url ?? saved.avatarUrl}
                />
              </div>
              <div className="profile-photo-description">
                {selection && (
                  <p className="profile-file-name">{selection.file.name}</p>
                )}
                <p className="profile-help" id="profile-photo-help">
                  JPEG, PNG, or WebP up to 5 MiB.
                </p>
                <label className="auth-secondary profile-file-control">
                  <input
                    type="file"
                    className="sr-only"
                    accept={allowedTypes.join(",")}
                    onChange={choosePhoto}
                    aria-label="Choose profile picture"
                    aria-describedby="profile-photo-help"
                    disabled={busy}
                  />
                  <ImagePlus size={18} aria-hidden="true" />
                  {saved.avatarUrl ? "Replace photo" : "Choose photo"}
                </label>
              </div>
            </div>
            {(photoError || photoMutation.isError) && (
              <p className="auth-feedback auth-error" role="alert">
                {photoError ||
                  profileErrorMessage(
                    photoMutation.error,
                    "Photo could not be updated. Try again.",
                  )}
              </p>
            )}
            {photoMutation.isSuccess && (
              <p className="auth-feedback auth-success" role="status">
                {photoMutation.variables === null
                  ? "Photo removed."
                  : "Photo saved."}
              </p>
            )}
            <div className="auth-actions">
              {selection && (
                <>
                  <button
                    className="auth-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => photoMutation.mutate(selection.file)}
                  >
                    {photoMutation.isPending ? "Saving photo..." : "Save photo"}
                  </button>
                  <button
                    className="auth-secondary"
                    type="button"
                    disabled={busy}
                    onClick={cancelPreview}
                  >
                    Cancel preview
                  </button>
                </>
              )}
              {!selection && saved.avatarUrl && (
                <button
                  className="auth-secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPhotoError("");
                    photoMutation.mutate(null);
                  }}
                >
                  {photoMutation.isPending
                    ? "Removing photo..."
                    : "Remove photo"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
