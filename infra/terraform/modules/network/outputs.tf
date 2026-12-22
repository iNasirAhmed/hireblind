# The module's results: what a caller can read back, e.g. to put a VM in this network.

output "network_id" {
  description = "The network, for resources that must be attached to it."
  value       = google_compute_network.this.id
}

output "subnet_id" {
  description = "The subnet a VM's network interface goes in."
  value       = google_compute_subnetwork.this.id
}

output "ssh_tag" {
  description = "Tag to put on a VM so that it accepts SSH through Identity-Aware Proxy."
  value       = var.ssh_tag
}
