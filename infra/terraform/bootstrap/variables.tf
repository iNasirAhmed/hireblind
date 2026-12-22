# Inputs. Nothing about one particular Google Cloud account is written into the code; it comes
# in through these, from a terraform.tfvars file (see terraform.tfvars.example).

variable "project_id" {
  description = "The Google Cloud project everything is created in, e.g. hireblind-prod."
  type        = string
}

variable "region" {
  description = "Where resources live. us-central1 is among the cheapest; asia-south1 (Mumbai) is closer to India."
  type        = string
  default     = "us-central1"
}
