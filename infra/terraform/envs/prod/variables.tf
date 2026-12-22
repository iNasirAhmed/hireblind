variable "project_id" {
  description = "The Google Cloud project production runs in."
  type        = string
}

variable "region" {
  description = "Region for production's resources."
  type        = string
  default     = "us-central1"
}
