# ADR-011 Private entry images

Image entries have one attachment. PostgreSQL stores its private Storage object path, dimensions, and byte count. The upload API checks the decoded image, auto-orients it, and produces a WebP with a maximum side of 2,048 pixels. It accepts one JPEG, PNG, or WebP file up to 5 MiB. Using the existing image limit and encoder keeps validation consistent with profiles and cabinet photos.

The private `entry-images` bucket uses the signed-in user's token and owner policies. Express checks cabinet ownership and active entry status before issuing a five-minute signed URL. The shelf requests the image only when its viewer opens.

Entry and cabinet Trash leave files in place. A permanent delete records that cleanup has started before making Storage requests. Restore is blocked from that point. If deletion is interrupted, the same action retries removal of the same object paths. An unsuccessful upload save checks for a committed attachment before attempting to remove an unused file. Cleanup failures in that upload recovery path are logged for investigation.
