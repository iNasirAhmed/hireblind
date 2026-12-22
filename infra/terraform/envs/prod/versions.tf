terraform {
  required_version = ">= 1.9"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.0"
    }
  }

  # Where this environment's state lives: the bucket that bootstrap/ created, under "prod/".
  # A second environment would use the same bucket with another prefix.
  #
  # The bucket's name is not written here, because a backend block cannot use variables and
  # the name contains the project id. It is passed in when initialising:
  #   terraform init -backend-config=backend.gcs.tfbackend
  backend "gcs" {
    prefix = "prod"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
