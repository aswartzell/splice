using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public class GameManager : MonoBehaviour
{
	//----------------------------------------
	// handles
	public GameObject UISearch;
	public GameObject UIBlank;
	public GameObject UIDetails;
	public bool pause = true;
	public 

	//-----------------------------------------
	// function definitions
	void Start () { 
		Time.timeScale = 0f;
	}

	// Update is called once per frame
	void Update ()
	{
		if (Input.GetKeyDown("escape")) TogglePauseMenu();
	}

	public void TogglePauseMenu()
	{
		// not the optimal way but for the sake of readability
		if (pause)
		{
			UISearch.GetComponentInChildren<Canvas>().enabled = false;
			UIDetails.GetComponentInChildren<Canvas>().enabled = false;
			UIBlank.GetComponentInChildren<Canvas>().enabled = true;
			pause = false;
			Time.timeScale = 1.0f;
		}
		else
		{
			UISearch.GetComponentInChildren<Canvas>().enabled = true;
			UIDetails.GetComponentInChildren<Canvas>().enabled = true;
			UIBlank.GetComponentInChildren<Canvas>().enabled = false;
			pause = true;
			Time.timeScale = 0f;
		}

		Debug.Log("GAMEMANAGER:: TimeScale: " + Time.timeScale);
	}

	public void Test(){
		Debug.Log ("Button was pressed");
	}

}