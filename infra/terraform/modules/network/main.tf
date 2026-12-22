# Module: network
#
# The private network the application VM lives in, and the rule for who may reach it.
# A module knows nothing about "production": everything specific arrives through variables.tf,
# and what other code needs back leaves through outputs.tf.

# A network of our own, with no subnets created for us. (The "default" network every project
# starts with has wide-open rules; nothing of ours goes in it.)
resource "google_compute_network" "this" {
  name                    = var.name
  auto_create_subnetworks = false
}

# One range of private addresses, in one region. The VM gets its address from here.
resource "google_compute_subnetwork" "this" {
  name          = "${var.name}-${var.region}"
  region        = var.region
  network       = google_compute_network.this.id
  ip_cidr_range = var.subnet_cidr

  # Lets the VM reach Google's own services (storage buckets) over Google's network.
  private_ip_google_access = true
}

# A new network refuses every incoming connection and allows every outgoing one. This is the
# only exception we add: SSH, and only from Google's Identity-Aware Proxy, which checks who you
# are before it forwards the connection. So port 22 is never open to the internet.
#
# The website needs no rule at all: the Cloudflare tunnel on the VM dials out to Cloudflare,
# and visitors come in through that connection.
resource "google_compute_firewall" "ssh_from_iap" {
  name      = "${var.name}-allow-ssh-from-iap"
  network   = google_compute_network.this.id
  direction = "INGRESS"

  # The address range Google publishes for Identity-Aware Proxy.
  source_ranges = ["35.235.240.0/20"]
  # Applies only to VMs that carry this tag.
  target_tags = [var.ssh_tag]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}
