# Bootstrap: the one thing that has to exist before the rest of the infrastructure code can run.
#
# Terraform remembers what it has built in a "state" file. Without it, Terraform cannot tell a
# VM it created yesterday from one it still has to create. That file must live somewhere safe
# and shared, not on a laptop, so it goes in a storage bucket.
#
# This folder creates that bucket. It is run once, by hand. Its own state stays on the machine
# that ran it (there is no bucket yet to put it in), which is fine: it describes one bucket.

resource "google_storage_bucket" "terraform_state" {
  # Bucket names are unique across all of Google Cloud, so the project id is part of the name.
  name     = "${var.project_id}-tfstate"
  location = var.region

  # State can contain secrets (passwords, keys). Nobody outside the project may ever read it.
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  # Keep old copies of the state. If a run goes wrong, the previous state can be restored.
  versioning {
    enabled = true
  }

  # ...but not forever: once a copy has 20 newer ones, delete it.
  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  # Losing this bucket means Terraform forgets everything it manages. Refuse to delete it.
  lifecycle {
    prevent_destroy = true
  }
}
