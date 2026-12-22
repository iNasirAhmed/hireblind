# The module's inputs: what a caller must or may tell it.

variable "name" {
  description = "Name of the network; also the prefix for what is created inside it."
  type        = string
}

variable "region" {
  description = "Region for the subnet."
  type        = string
}

variable "subnet_cidr" {
  description = "Private address range for the subnet."
  type        = string
  default     = "10.10.0.0/24"
}

variable "ssh_tag" {
  description = "VMs carrying this tag accept SSH through Identity-Aware Proxy."
  type        = string
  default     = "ssh-via-iap"
}
