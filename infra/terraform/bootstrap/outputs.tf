# Values printed after `terraform apply`, for the next step to use.

output "state_bucket" {
  description = "Name of the bucket that holds Terraform state. The environment folders point at it."
  value       = google_storage_bucket.terraform_state.name
}
