# Which Terraform, and which plugins ("providers"), this code needs.
#
# Terraform itself knows nothing about Google Cloud. The google provider is the plugin that
# turns a block like `resource "google_storage_bucket"` into calls to Google's API.
terraform {
  required_version = ">= 1.9"

  required_providers {
    google = {
      source = "hashicorp/google"
      # "~> 8.0" means any 8.x: new features and fixes, but never 9.0, which may change behaviour.
      version = "~> 8.0"
    }
  }
}

# Settings every Google resource in this folder shares, so they are not repeated on each one.
provider "google" {
  project = var.project_id
  region  = var.region
}
