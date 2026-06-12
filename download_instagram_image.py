import os
import re
import sys
import shutil
import subprocess
import argparse

# Auto-install instaloader if not present
try:
    import instaloader
except ImportError:
    print("Installing required dependency 'instaloader'...")
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "instaloader"])
        import instaloader
    except Exception as e:
        print(f"Failed to install instaloader automatically. Please run: pip install instaloader. Error: {e}")
        sys.exit(1)

def extract_shortcode(url):
    # Matches /p/SHORTCODE/ or /reel/SHORTCODE/ or /tv/SHORTCODE/ or /share/p/SHORTCODE/
    match = re.search(r"/(?:p|reel|tv|share/p)/([^/?#]+)", url)
    return match.group(1) if match else None

def download_instagram_image(url, output_dir="Product image", login_username=None, L=None):
    shortcode = extract_shortcode(url)
    if not shortcode:
        print(f"Error: Could not parse shortcode from URL: {url}")
        return None
        
    print(f"\nFetching Instagram post: {shortcode}...")
    
    if L is None:
        L = instaloader.Instaloader(
            download_videos=False,
            download_video_thumbnails=False,
            download_geotags=False,
            download_comments=False,
            save_metadata=False,
            post_metadata_txt_pattern=""
        )
        if login_username:
            try:
                L.load_session_from_file(login_username)
                print(f"Loaded Instagram session for: {login_username}")
            except Exception:
                print(f"No saved session found for {login_username}. Prompting for password...")
                try:
                    L.interactive_login(login_username)
                except Exception as login_err:
                    print(f"Login failed: {login_err}. Attempting anonymous download...")

    # Use a clean relative target directory name in current directory
    temp_target = "temp_instagram_download_target"
    if os.path.exists(temp_target):
        shutil.rmtree(temp_target)
        
    try:
        post = instaloader.Post.from_shortcode(L.context, shortcode)
        L.download_post(post, target=temp_target)
        
        # Find downloaded JPEG files
        if not os.path.exists(temp_target):
            print(f"Error: Temporary download directory does not exist for post {shortcode}.")
            return None
            
        downloaded_files = os.listdir(temp_target)
        jpg_files = [f for f in downloaded_files if f.endswith(".jpg")]
        
        if not jpg_files:
            print(f"Error: No image files found for post {shortcode}.")
            return None
        
        # Sort files to maintain carousel order if applicable
        jpg_files.sort()
        
        copied_paths = []
        os.makedirs(output_dir, exist_ok=True)
        
        for i, jpg_file in enumerate(jpg_files):
            src_path = os.path.join(temp_target, jpg_file)
            # If it's a carousel, append indices to filenames
            suffix = f"_{i+1}" if len(jpg_files) > 1 else ""
            dest_name = f"{shortcode}{suffix}.jpg"
            dest_path = os.path.join(output_dir, dest_name)
            
            shutil.copy2(src_path, dest_path)
            copied_paths.append(dest_path)
            print(f"Success! Image saved: {dest_path}")
            
        return copied_paths
        
    except Exception as e:
        print(f"Error fetching post {shortcode}: {e}")
        print("\nTip: If you are getting 403 Forbidden or login errors, the post might be private or login-gated.")
        print("Run the script with: python download_instagram_image.py -l YOUR_USERNAME \"URL\"")
        return None
    finally:
        if os.path.exists(temp_target):
            try:
                shutil.rmtree(temp_target)
            except Exception:
                pass

if __name__ == "__main__":
    print("=" * 70)
    print("INSTAGRAM IMAGE DOWNLOADER")
    print("=" * 70)
    print("NOTE FOR POWERSHELL USERS:")
    print("Always enclose Instagram URLs in double quotes (e.g. \"https://...\").")
    print("Otherwise, PowerShell interprets '&' characters as command separators and fails.")
    print("=" * 70)

    parser = argparse.ArgumentParser(description="Download Instagram images from post URLs.")
    parser.add_argument("-l", "--login", help="Instagram username for authenticated downloads")
    parser.add_argument("urls", nargs="+", help="Instagram post URLs")
    args = parser.parse_args()
        
    output_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Product image")
    
    # Initialize shared Instaloader instance
    L = instaloader.Instaloader(
        download_videos=False,
        download_video_thumbnails=False,
        download_geotags=False,
        download_comments=False,
        save_metadata=False,
        post_metadata_txt_pattern=""
    )
    if args.login:
        try:
            L.load_session_from_file(args.login)
            print(f"Loaded Instagram session for: {args.login}")
        except Exception:
            print(f"No saved session found for {args.login}. Prompting for password...")
            try:
                L.interactive_login(args.login)
            except Exception as login_err:
                print(f"Login failed: {login_err}. Continuing with anonymous download...")

    for url in args.urls:
        download_instagram_image(url, output_dir, L=L)
